"""Staff side of orders: list, cashier orders, status changes and payments."""
import secrets
from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import pricing, repo, uploads
from .auth import current_user, require_perm
from .orders import CartItem, fail, insert_unique, menu_lines, now_iso, ALPHABET
from .permissions import has_perm
from .serialize import out

router = APIRouter(prefix="/orders", tags=["staff orders"])


class KasirIn(BaseModel):
    type: Literal["makan-tempat", "bawa-pulang"]
    payment: Literal["tunai", "qris"]
    items: list[CartItem] = Field(max_length=100)
    name: str = Field(default="", max_length=80)
    tableNo: str | None = Field(default=None, max_length=20)
    note: str = Field(default="", max_length=300)
    cashReceived: int | None = Field(default=None, ge=0, le=1_000_000_000)


class ReasonIn(BaseModel):
    reason: str = Field(max_length=300)


class FeeIn(BaseModel):
    fee: int = Field(ge=0, le=10_000_000)


class PickupIn(BaseModel):
    time: str = Field(max_length=50)


def staff_order(o: dict) -> dict:
    d = out(o)
    d["hasProof"] = bool(d.pop("proof", None))
    return d


async def get_order(order_id: str) -> dict:
    o = await repo.order_by("_id", order_id)
    if not o:
        fail("Pesanan tidak ditemukan.", 404)
    return o


def reason_of(body: ReasonIn, message: str) -> str:
    reason = body.reason.strip()
    if not reason:
        fail(message)
    return reason


async def change(o: dict, changes: dict, user: dict, to: str | None = None, note: str | None = None) -> dict:
    """Save only if status and payment are still what we checked (two staff clicking at once)."""
    log = None
    if to:
        changes = {**changes, "status": to}
        log = {"at": now_iso(), "from": o["status"], "to": to, "by": user["name"], "note": note}
    if not await repo.update_order_if(o["_id"], {"status": o["status"], "payStatus": o["payStatus"]}, changes, log):
        fail("Pesanan baru saja diubah orang lain. Muat ulang halaman.", 409)
    return staff_order(await get_order(o["_id"]))


@router.get("")
async def list_orders(user: dict = Depends(current_user)):
    if has_perm(user["role"], "pesanan") or has_perm(user["role"], "dashboard"):
        return [staff_order(o) for o in await repo.orders_list(None, 1000)]
    if has_perm(user["role"], "dapur"):  # kitchen: only what it needs, no phone or address
        hidden = ("phone", "address", "cashReceived", "change")
        return [{k: v for k, v in staff_order(o).items() if k not in hidden}
                for o in await repo.orders_list(["diproses", "selesai"], 200)]
    fail("Anda tidak punya hak untuk aksi ini.", 403)


@router.post("/kasir", status_code=201)
async def create_kasir_order(body: KasirIn, user: dict = Depends(require_perm("kasir"))):
    if not body.items:
        fail("Pesanan harus berisi minimal satu menu.")
    lines = await menu_lines(body.items, require_available=True)
    for _ in range(5):
        q = await pricing.quote(lines)
        if not q["promo"] or await repo.claim_promo(q["promo"]):
            break
    else:
        fail("Promo sedang ramai, coba lagi.", 409)
    promo = q["promo"]
    try:
        cash, change_due = None, None
        if body.payment == "tunai":
            cash = body.cashReceived or 0
            if cash < q["total"]:
                fail("Uang diterima kurang dari total.")
            change_due = cash - q["total"]
        created = now_iso()
        order = {
            "_id": secrets.token_hex(12), "token": "".join(secrets.choice(ALPHABET) for _ in range(16)),
            "source": "kasir", "type": body.type,
            "items": [{"menuId": m["_id"], "name": m["name"], "price": m["price"], "qty": n} for m, n in lines],
            "subtotal": q["subtotal"], "discount": q["discount"], "total": q["total"], "shippingFee": None,
            "promoId": promo["_id"] if promo else None, "payment": body.payment, "payStatus": "lunas",
            "status": "diproses", "name": body.name.strip() or "Tamu Kasir", "phone": "-", "note": body.note,
            "pickupTime": "Langsung", "tableNo": body.tableNo or None, "cashReceived": cash,
            "change": change_due, "proof": None, "createdAt": created,
            "logs": [{"at": created, "from": None, "to": "diproses", "by": user["name"]}],
        }
        await insert_unique(repo.insert_order, order, "number", lambda n: n)
    except Exception:
        if promo:
            await repo.release_promo(promo["_id"])
        raise
    return staff_order(order)


@router.get("/{order_id}/proof")
async def view_proof(order_id: str, user: dict = Depends(require_perm("bayar"))):
    o = await get_order(order_id)
    if not o.get("proof") or not uploads.path_of(o["proof"]).is_file():
        fail("Bukti bayar tidak ditemukan.", 404)
    return FileResponse(uploads.path_of(o["proof"]), headers={
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.post("/{order_id}/forward")
async def forward(order_id: str, user: dict = Depends(require_perm("proses"))):
    o = await get_order(order_id)
    if o["status"] != "menunggu":
        fail("Hanya pesanan berstatus Menunggu yang bisa diteruskan ke dapur.")
    s = await repo.settings_doc()
    if o["payment"] == "qris" and s["requirePaidQris"] and o["payStatus"] != "lunas":
        fail("Pesanan QRIS harus lunas sebelum diteruskan ke dapur.")
    return await change(o, {}, user, "diproses")


@router.post("/{order_id}/complete")
async def complete(order_id: str, user: dict = Depends(require_perm("proses"))):
    o = await get_order(order_id)
    if o["status"] != "diproses":
        fail("Hanya pesanan yang sedang diproses yang bisa diselesaikan.")
    return await change(o, {"completedAt": now_iso()}, user, "selesai")


@router.post("/{order_id}/cancel")
async def cancel(order_id: str, body: ReasonIn, user: dict = Depends(require_perm("pesanan.kelola"))):
    o = await get_order(order_id)
    if o["status"] not in ("menunggu", "konfirmasi-ongkir", "diproses"):
        fail("Pesanan ini tidak bisa dibatalkan.")
    reason = reason_of(body, "Alasan pembatalan wajib diisi.")
    result = await change(o, {"cancelReason": reason}, user, "dibatalkan", reason)
    # Reached only if this request did the cancelling, so nothing is given back twice.
    if o.get("promoId"):
        await repo.release_promo(o["promoId"])
    if o.get("packageUnits"):
        await repo.release_quota(o["date"], o["packageUnits"])
    if o.get("reservationId"):
        await repo.reject_reservation(o["reservationId"], "Pesanan paket dibatalkan")
    return result


@router.post("/{order_id}/paid")
async def mark_paid(order_id: str, user: dict = Depends(require_perm("bayar"))):
    o = await get_order(order_id)
    if o["payStatus"] == "lunas":
        fail("Pesanan sudah lunas.")
    if o["status"] == "dibatalkan":
        fail("Pesanan sudah dibatalkan.")
    if o["status"] == "konfirmasi-ongkir":
        fail("Isi ongkir dulu sebelum menandai lunas.")
    return await change(o, {"payStatus": "lunas"}, user)


@router.post("/{order_id}/verify")
async def verify(order_id: str, user: dict = Depends(require_perm("bayar"))):
    o = await get_order(order_id)
    if o["payStatus"] != "verifikasi":
        fail("Tidak ada bukti bayar yang menunggu verifikasi.")
    return await change(o, {"payStatus": "lunas", "rejectReason": None}, user)


@router.post("/{order_id}/reject")
async def reject(order_id: str, body: ReasonIn, user: dict = Depends(require_perm("bayar"))):
    o = await get_order(order_id)
    if o["payStatus"] != "verifikasi":
        fail("Tidak ada bukti bayar yang menunggu verifikasi.")
    reason = reason_of(body, "Alasan penolakan wajib diisi.")
    return await change(o, {"payStatus": "ditolak", "rejectReason": reason}, user)


@router.post("/{order_id}/shipping")
async def shipping(order_id: str, body: FeeIn, user: dict = Depends(require_perm("pesanan.kelola"))):
    o = await get_order(order_id)
    if o["status"] != "konfirmasi-ongkir":
        fail("Ongkir hanya untuk paket hantaran yang dikirim.")
    money = {"shippingFee": body.fee, "total": o["subtotal"] - o["discount"] + body.fee}
    note = "Ongkir Rp " + f"{body.fee:,}".replace(",", ".")
    return await change(o, money, user, "menunggu", note)


@router.post("/{order_id}/pickup")
async def pickup(order_id: str, body: PickupIn, user: dict = Depends(require_perm("pesanan.kelola"))):
    o = await get_order(order_id)
    if not body.time.strip():
        fail("Jam tidak boleh kosong.")
    return await change(o, {"pickupConfirmed": body.time.strip()}, user)
