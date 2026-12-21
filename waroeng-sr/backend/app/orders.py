"""Customer side of orders: quote, create, track, proof upload, self-cancel."""
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field, ValidationError

from . import pricing, repo, uploads
from .auth import _client_ip
from .serialize import out
from .timeutil import wib_now, wib_today

router = APIRouter(prefix="/orders", tags=["orders"])

ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"
TIME_RE = re.compile(r"^([01]?\d|2[0-3])[:.][0-5]\d$")


class CartItem(BaseModel):
    menuId: str
    qty: int = Field(ge=1, le=50)


class QuoteIn(BaseModel):
    items: list[CartItem] = Field(max_length=100)


class PackageIn(BaseModel):
    date: str
    time: str
    # eat-in package
    unggas: str = "Ayam"
    size: Literal["ons", "kg"] = "ons"  # also the weight for hantaran
    qty: int = Field(default=1, ge=1, le=1000)
    people: int = Field(default=4, ge=1, le=1000)
    reserve: bool = False
    # hantaran
    ekor: int = Field(default=1, ge=1, le=3)
    ayam: int = Field(default=0, ge=0, le=3)
    entok: int = Field(default=0, ge=0, le=3)
    bebek: int = Field(default=0, ge=0, le=3)
    courier: Literal["Go Send", "Grab Express", "Shopee"] | None = None
    address: str = Field(default="", max_length=500)


class OrderIn(BaseModel):
    type: Literal["bawa-pulang", "makan-tempat", "paket-tempat", "paket-hantaran"]
    payment: Literal["kasir", "qris"]
    name: str
    phone: str
    note: str = ""
    items: list[CartItem] = Field(default=[], max_length=100)
    pickupAsap: bool = True
    pickupTime: str | None = None
    people: int | None = Field(default=None, ge=1, le=1000)
    tableNo: str | None = Field(default=None, max_length=20)
    pkg: PackageIn | None = None


class TrackIn(BaseModel):
    number: str
    phone: str


class CancelIn(BaseModel):
    token: str
    reason: str = Field(default="", max_length=300)


def fail(message: str, status: int = 400):
    raise HTTPException(status, message)


def normalize_phone(p: str) -> str | None:
    d = re.sub(r"\D", "", p)
    if d.startswith("0"):
        d = "62" + d[1:]
    elif d.startswith("8"):
        d = "62" + d
    return d if re.fullmatch(r"62\d{8,13}", d) else None


def to_min(t: str) -> int:
    if not TIME_RE.match(t):
        fail("Format jam tidak valid.")
    h, m = t.replace(".", ":").split(":")
    return int(h) * 60 + int(m)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def public_order(o: dict) -> dict:
    """What a customer may see: no proof file name, no staff names."""
    d = out(o)
    d["hasProof"] = bool(d.pop("proof", None))
    d["logs"] = [{**x, "by": x["by"] if x["by"] == "Pelanggan" else "Staf"} for x in d["logs"]]
    return d


async def menu_lines(items: list[CartItem], require_available: bool) -> list[tuple[dict, int]]:
    menu = {m["_id"]: m for m in await repo.menu_all()}
    totals: dict[str, int] = {}
    for i in items:
        totals[i.menuId] = totals.get(i.menuId, 0) + i.qty
    if any(q > 50 for q in totals.values()):
        fail("Jumlah tiap menu harus 1 sampai 50.")
    if require_available:
        bad = [menu[k]["name"] if k in menu else "menu tidak dikenal"
               for k in totals if k not in menu or not menu[k]["available"]]
        if bad:
            fail("Menu sedang habis: " + ", ".join(bad))
    return [(menu[k], q) for k, q in totals.items() if k in menu]


@router.post("/quote")
async def quote(body: QuoteIn):
    q = await pricing.quote(await menu_lines(body.items, require_available=False))
    return {**q, "promo": out(q["promo"])}


def check_package(o: OrderIn, s: dict) -> tuple[str, int, int]:
    """Returns (description, price, units)."""
    p = o.pkg
    if not p:
        fail("Data paket belum lengkap.")
    min_date = (wib_now() + timedelta(days=s["preOrderDays"])).strftime("%Y-%m-%d")
    try:
        valid = datetime.strptime(p.date, "%Y-%m-%d").strftime("%Y-%m-%d") == p.date
    except ValueError:
        valid = False
    if not valid or p.date < min_date:
        fail(f"Pre-order paling cepat untuk tanggal {min_date}.")
    if not to_min(s["openHour"]) <= to_min(p.time) <= to_min(s["closeHour"]):
        fail(f"Jam harus dalam jam buka {s['openHour']}–{s['closeHour']}.")
    if o.type == "paket-tempat":
        if p.unggas not in pricing.UNGGAS:
            fail("Jenis unggas tidak dikenal.")
        label, price = pricing.SIZE_TEMPAT[p.size]
        desc = f"Paket {p.unggas} {label} ×{p.qty} (untuk {p.qty * 4} orang, termasuk nasi & es teh)"
        return desc, price * p.qty, p.qty
    if p.ayam + p.entok + p.bebek != p.ekor:
        fail(f"Total komposisi harus sama dengan jumlah ekor ({p.ekor}).")
    if p.courier and not p.address.strip():
        fail("Isi alamat lengkap pengiriman.")
    label = pricing.SIZE_TEMPAT[p.size][0]
    desc = f"Paket Hantaran {p.ekor} ekor ({label}) — ayam {p.ayam}, entok {p.entok}, bebek {p.bebek}"
    return desc, pricing.HANTARAN[p.size][p.ekor - 1], p.ekor


def pickup_time(o: OrderIn, s: dict) -> str:
    if o.type == "bawa-pulang" and o.pickupAsap:
        return f"Secepatnya (± {s['minDelay']} menit)"
    takeaway = o.type == "bawa-pulang"
    if not o.pickupTime:
        fail("Pilih jam ambil." if takeaway else "Isi jam kedatangan.")
    now = wib_now()
    t, current = to_min(o.pickupTime), now.hour * 60 + now.minute
    if takeaway and t < current + s["minDelay"]:
        fail(f"Jam ambil minimal {s['minDelay']} menit dari sekarang.")
    if not takeaway and t < current:
        fail("Jam kedatangan tidak boleh lebih awal dari jam sekarang.")
    if not to_min(s["openHour"]) <= t <= to_min(s["closeHour"]):
        fail(f"Jam harus dalam jam buka {s['openHour']}–{s['closeHour']}.")
    if not takeaway and not o.people:
        fail("Isi jumlah orang.")
    return o.pickupTime


async def insert_unique(insert, doc: dict, field: str, make):
    """Random 4-digit number (5 digits if it keeps colliding), enforced by a unique index."""
    for attempt in range(60):
        n = 1000 + secrets.randbelow(9000) if attempt < 40 else 10000 + secrets.randbelow(90000)
        doc[field] = make(n)
        try:
            await insert(doc)
            return
        except repo.Duplicate:
            continue
    fail("Gagal membuat nomor, coba lagi.", 503)


@router.post("", status_code=201)
async def create_order(data: str = Form(), proof: UploadFile | None = File(default=None)):
    """multipart/form-data: 'data' = the order as JSON text, 'proof' = image (QRIS)."""
    try:
        o = OrderIn.model_validate_json(data)
    except ValidationError as e:
        raise RequestValidationError(e.errors(include_url=False, include_context=False))
    s = await repo.settings_doc()
    if not s:
        fail("Pengaturan belum diisi. Jalankan seed.py.", 503)

    name = o.name.strip()
    if not 2 <= len(name) <= 80:
        fail("Nama harus 2 sampai 80 karakter.")
    phone = normalize_phone(o.phone)
    if not phone:
        fail("Nomor WhatsApp tidak valid (contoh: 081234567890).")
    if o.type == "bawa-pulang" and not s["acceptTakeaway"]:
        fail("Pesanan bawa pulang sedang tidak diterima.")
    if o.type in ("makan-tempat", "paket-tempat") and not s["acceptDinein"]:
        fail("Pesanan makan di tempat sedang tidak diterima.")
    delivery = o.type == "paket-hantaran" and bool(o.pkg and o.pkg.courier)
    if delivery and not s["acceptDelivery"]:
        fail("Pengiriman paket sedang tidak diterima.")
    if len(o.note) > 300:
        fail("Catatan maksimal 300 karakter.")
    if o.type == "paket-hantaran" and o.payment != "qris":
        fail("Paket hantaran dibayar dengan QRIS.")

    is_package = o.type.startswith("paket-")
    lines, units = [], 0
    if is_package:
        desc, price, units = check_package(o, s)
        items = [{"menuId": o.type, "name": desc, "price": price, "qty": 1}]
        time = o.pkg.time
    else:
        if not o.items:
            fail("Pesanan harus berisi minimal satu menu.")
        lines = await menu_lines(o.items, require_available=True)
        items = [{"menuId": m["_id"], "name": m["name"], "price": m["price"], "qty": q} for m, q in lines]
        time = pickup_time(o, s)

    # Delivery orders pay later, after the admin sets the shipping fee.
    image = None
    if o.payment == "qris" and not delivery:
        if not proof:
            fail("Unggah bukti bayar QRIS terlebih dahulu sebelum mengirim pesanan.")
        image = await uploads.read_image(proof)

    promo, proof_name, quota_held, saved = None, None, False, False
    try:
        if is_package:
            if not await repo.claim_quota(o.pkg.date, units, s["paketQuota"]):
                left = max(0, s["paketQuota"] - await repo.quota_used(o.pkg.date))
                fail(f"Kuota paket tanggal {o.pkg.date} tersisa {left}.")
            quota_held = True
            money = {"subtotal": price, "discount": 0, "total": price}
        else:
            # If someone else took the last promo use just now, calculate again.
            for _ in range(5):
                q = await pricing.quote(lines)
                if not q["promo"] or await repo.claim_promo(q["promo"]):
                    break
            else:
                fail("Promo sedang ramai, coba kirim lagi.", 409)
            promo = q["promo"]
            money = {k: q[k] for k in ("subtotal", "discount", "total")}

        if image:
            proof_name = uploads.save(image)
        status = "konfirmasi-ongkir" if delivery else "menunggu"
        created = now_iso()
        order = {
            "_id": secrets.token_hex(12), "token": "".join(secrets.choice(ALPHABET) for _ in range(16)),
            "source": "website", "type": o.type, "items": items, **money, "shippingFee": None,
            "promoId": promo["_id"] if promo else None, "payment": o.payment,
            "payStatus": "verifikasi" if proof_name else "belum", "status": status,
            "name": name, "phone": phone, "note": o.note, "pickupTime": time,
            "people": (o.pkg.people if o.type == "paket-tempat" else None) if is_package else o.people,
            "tableNo": o.tableNo or None, "proof": proof_name, "createdAt": created,
            "logs": [{"at": created, "from": None, "to": status, "by": "Pelanggan"}],
        }
        if is_package:
            order.update(packageDesc=desc, packageUnits=units, date=o.pkg.date,
                         courier=o.pkg.courier if delivery else None,
                         address=o.pkg.address.strip() if delivery else None)
        reserve = o.type == "paket-tempat" and o.pkg.reserve
        if reserve:
            order["reservationId"] = secrets.token_hex(12)
        await insert_unique(repo.insert_order, order, "number", lambda n: n)
        saved = True
        if reserve:
            res = {"_id": order["reservationId"], "name": name, "phone": phone, "date": o.pkg.date,
                   "time": o.pkg.time, "people": o.pkg.people, "note": desc, "status": "menunggu",
                   "fromPaket": True, "orderId": order["_id"], "createdAt": created}
            await insert_unique(repo.insert_reservation, res, "code", lambda n: f"RSV-{n}")
    except Exception:
        # Give back what we took, so a failed order does not eat promo uses or quota.
        if saved:
            await repo.delete_order(order["_id"])
        if promo:
            await repo.release_promo(promo["_id"])
        if quota_held:
            await repo.release_quota(o.pkg.date, units)
        uploads.remove(proof_name)
        raise
    return public_order(order)


@router.get("/track/{token}")
async def track_by_token(token: str):
    o = await repo.order_by("token", token)
    if not o:
        fail("Pesanan tidak ditemukan.", 404)
    return public_order(o)


@router.post("/track")
async def track_by_number(body: TrackIn, request: Request):
    key = f"track:{_client_ip(request)}"
    if await repo.fail_count(key, 15) >= 10:  # stops guessing the 4 phone digits
        fail("Terlalu banyak percobaan. Coba lagi dalam 15 menit.", 429)
    number = re.sub(r"\D", "", body.number)
    last4 = re.sub(r"\D", "", body.phone)[-4:]
    o = await repo.order_by("number", int(number)) if 0 < len(number) <= 6 else None
    if not o or len(last4) != 4 or not o["phone"].endswith(last4):
        await repo.record_fail(key)
        fail("Pesanan tidak ditemukan.", 404)
    return public_order(o)


# The secret token (not the id) proves the customer owns the order.
async def by_token_and_id(order_id: str, token: str) -> dict:
    o = await repo.order_by("token", token)
    if not o or o["_id"] != order_id:
        fail("Pesanan tidak ditemukan.", 404)
    return o


@router.post("/{order_id}/proof")
async def upload_proof(order_id: str, token: str = Form(), proof: UploadFile = File()):
    o = await by_token_and_id(order_id, token)
    if o["payment"] != "qris":
        fail("Metode bayar pesanan ini bukan QRIS.")
    if o["status"] == "konfirmasi-ongkir":
        fail("Tunggu admin mengonfirmasi ongkir sebelum membayar.")
    if o["status"] == "dibatalkan":
        fail("Pesanan sudah dibatalkan.")
    if o["payStatus"] not in ("belum", "ditolak"):
        fail("Bukti bayar sudah diterima.")
    name = uploads.save(await uploads.read_image(proof))
    ok = await repo.update_order_if(
        order_id, {"payStatus": {"$in": ["belum", "ditolak"]}, "status": {"$ne": "dibatalkan"}},
        {"proof": name, "payStatus": "verifikasi", "rejectReason": None})
    if not ok:
        uploads.remove(name)
        fail("Status pesanan baru saja berubah. Muat ulang halaman.", 409)
    uploads.remove(o.get("proof"))  # the old, rejected image
    return public_order(await repo.order_by("_id", order_id))


@router.post("/{order_id}/cancel-customer")
async def cancel_by_customer(order_id: str, body: CancelIn):
    o = await by_token_and_id(order_id, body.token)
    if o["status"] not in ("menunggu", "konfirmasi-ongkir"):
        fail("Pesanan sudah diproses dapur, hubungi resto lewat WhatsApp.")
    if o["payStatus"] in ("lunas", "verifikasi"):
        fail("Pesanan sudah dibayar. Ajukan pembatalan & pengembalian dana lewat WhatsApp.")
    reason = body.reason.strip()
    note = "Dibatalkan pelanggan" + (f": {reason}" if reason else "")
    ok = await repo.update_order_if(
        order_id, {"status": o["status"], "payStatus": o["payStatus"]},
        {"status": "dibatalkan", "cancelReason": note},
        {"at": now_iso(), "from": o["status"], "to": "dibatalkan", "by": "Pelanggan", "note": note})
    if not ok:
        fail("Status pesanan baru saja berubah. Muat ulang halaman.", 409)
    if o.get("promoId"):
        await repo.release_promo(o["promoId"])
    if o.get("packageUnits"):
        await repo.release_quota(o["date"], o["packageUnits"])
    if o.get("reservationId"):
        await repo.set_reservation_status(o["reservationId"], "dibatalkan")
    return public_order(await repo.order_by("_id", order_id))
