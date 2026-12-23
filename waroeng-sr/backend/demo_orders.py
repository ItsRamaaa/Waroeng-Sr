"""Fill a DEMO database so the site looks like it has been running for 90 days.
Run from the backend folder:
python demo_orders.py   (DB_NAME must end in _demo)
Safe to run again: it replaces only its own demo data."""
import asyncio
import base64
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app import repo, uploads
from app.config import settings
from app.db import db
from app.pricing import HANTARAN, SIZE_TEMPAT
from app.timeutil import WIB

DAYS = 90

# Dishes ordered together, how popular, and between which hours (WIB).
# Change the weights to change which menu becomes the best seller.
PATTERNS = [
    (["m4", "m12"], 22, 17, 19),   # Nasi Goreng Kambing + Es Teh  <- food number 1
    (["m1", "m12"], 16, 11, 13),   # Tengkleng + Es Teh
    (["m15", "m13"], 12, 14, 16),  # Mendoan + Kopi
    (["m6"], 8, 9, 10),
    (["m2"], 7, 11, 13),
    (["m9"], 5, 11, 13),
    (["m10", "m12"], 5, 14, 16),
    (["m11"], 4, 18, 20),
    (["m5", "m14"], 4, 18, 20),
    (["m8"], 3, 14, 16),
    (["m7", "m13"], 3, 9, 10),
    (["m3"], 3, 11, 13),
    (["m16"], 2, 14, 16),
]
NAMES = ["Budi Santoso", "Siti Rahayu", "Agus Prasetyo", "Dewi Lestari", "Rizky Ramadhan",
         "Putri Anggraini", "Bambang Wijaya", "Nur Aini", "Fajar Nugroho", "Intan Permata",
         "Hendra Kurniawan", "Wulan Sari", "Dimas Saputra", "Ratna Kusuma", "Yoga Pratama"]

# A 1x1 picture, used as the fake QRIS payment proof.
PROOF = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")

now = datetime.now(WIB)


def iso(at: datetime) -> str:
    return at.astimezone(timezone.utc).isoformat()


def customer() -> dict:
    i = random.randrange(len(NAMES))
    return {"name": NAMES[i], "phone": f"62812000000{i:02}"}


async def remove_old_demo() -> None:
    mine = {"_id": {"$regex": "^demo"}}
    for o in await db.orders.find(mine).to_list(None):
        uploads.remove(o.get("proof"))
        if o["status"] != "dibatalkan":
            if o.get("packageUnits"):
                await repo.release_quota(o["date"], o["packageUnits"])
            if o.get("promoId"):
                await repo.release_promo(o["promoId"])
    for coll in (db.orders, db.reservations, db.stock_logs):
        await coll.delete_many(mine)


class Builder:
    def __init__(self, menu: dict):
        self.menu = menu
        self.orders: list[dict] = []
        self.reservations: list[dict] = []

    def order(self, at: datetime, lines: list[tuple[str, int]], **extra) -> dict:
        n = len(self.orders) + 1
        items = [{"menuId": i, "name": self.menu[i]["name"], "price": self.menu[i]["price"], "qty": q}
                 for i, q in lines]
        subtotal = sum(it["price"] * it["qty"] for it in items)
        o = {
            "_id": f"demo{n:05}", "token": f"DEMO{n:012}", "number": 900000 + n,
            "source": "website", "type": "bawa-pulang", "items": items,
            "subtotal": subtotal, "discount": 0, "total": subtotal, "shippingFee": None,
            "promoId": None, "payment": "kasir", "payStatus": "lunas", "status": "selesai",
            **customer(), "note": "", "pickupTime": at.strftime("%H:%M"), "people": None,
            "tableNo": None, "proof": None, "createdAt": iso(at), **extra,
        }
        o["logs"] = [{"at": o["createdAt"], "from": None, "to": o["status"], "by": "Demo"}]
        self.orders.append(o)
        return o

    def reservation(self, date, time: str, status: str, created: datetime, **extra) -> dict:
        n = len(self.reservations) + 1
        r = {
            "_id": f"demores{n:04}", "code": f"RSV-{900000 + n}", **customer(),
            "date": date.isoformat(), "time": time, "people": random.randint(2, 15),
            "note": "", "status": status, "createdAt": iso(created), **extra,
        }
        if status == "ditolak":
            r["rejectReason"] = "Meja sudah penuh"
        self.reservations.append(r)
        return r


def history(b: Builder) -> None:
    """Finished and cancelled orders from the past days."""
    weights = [p[1] for p in PATTERNS]
    for ago in range(DAYS, 0, -1):
        day = now - timedelta(days=ago)
        growth = 1 - ago / (DAYS * 2)  # the site slowly gets busier
        count = round(random.randint(6, 10) * growth * (1.5 if day.weekday() >= 5 else 1))
        for _ in range(count):
            ids, _w, first, last = random.choices(PATTERNS, weights)[0]
            at = day.replace(hour=random.randint(first, last), minute=random.randint(0, 59))
            qty = random.choices([1, 2, 3, 4], [60, 25, 10, 5])[0]
            o = b.order(at, [(i, qty) for i in ids])
            o["source"] = random.choice(["website", "website", "kasir"])
            o["type"] = random.choice(["bawa-pulang", "makan-tempat"])
            o["payment"] = random.choice(["tunai" if o["source"] == "kasir" else "kasir", "qris"])
            if o["type"] == "makan-tempat":
                o.update(people=qty, tableNo=str(random.randint(1, 12)))
            if random.random() < 0.05:
                o.update(status="dibatalkan", payStatus="belum", cancelReason="Pelanggan batal datang")
                o["logs"][0]["to"] = "dibatalkan"
            elif 11 <= at.hour < 14 and o["subtotal"] >= 50000:  # "Promo Makan Siang"
                o.update(discount=5000, total=o["subtotal"] - 5000, promoId="p1")


def live(b: Builder) -> None:
    """Today's unfinished orders, so Pesanan, Kasir and Dapur have something to do."""
    cases = [
        ("menunggu", "belum", "kasir"), ("menunggu", "belum", "kasir"),
        ("menunggu", "verifikasi", "qris"), ("menunggu", "verifikasi", "qris"),
        ("menunggu", "lunas", "qris"), ("menunggu", "ditolak", "qris"),
        ("diproses", "lunas", "kasir"), ("diproses", "lunas", "qris"), ("diproses", "belum", "kasir"),
        ("selesai", "lunas", "kasir"), ("selesai", "lunas", "qris"),
    ]
    for n, (status, pay, method) in enumerate(cases):
        ids = random.choice(PATTERNS)[0]
        o = b.order(now - timedelta(minutes=5 + n * 7), [(i, random.randint(1, 3)) for i in ids],
                    status=status, payStatus=pay, payment=method)
        o["pickupTime"] = "Secepatnya (± 30 menit)"
        if pay in ("verifikasi", "lunas", "ditolak") and method == "qris":
            o["proof"] = uploads.save((PROOF, "png"))
        if pay == "ditolak":
            o["rejectReason"] = "Nominal tidak sesuai"


async def packages(b: Builder, quota: int) -> None:
    for n, ago in enumerate([75, 60, 45, 30, 21, 14, 7, 3, -2, -3, -5, -8]):
        date = (now - timedelta(days=ago)).date()
        future = ago < 0
        created = (now - timedelta(days=max(ago + 3, 0), minutes=n + 1))
        delivery = n % 2 == 0
        units = random.randint(1, 2)
        if delivery:
            desc = f"Paket Hantaran {units} ekor ({SIZE_TEMPAT['ons'][0]}) — ayam {units}, entok 0, bebek 0"
            price, kind = HANTARAN["ons"][units - 1], "paket-hantaran"
        else:
            label, one = SIZE_TEMPAT["ons"]
            desc = f"Paket Ayam {label} ×{units} (untuk {units * 4} orang, termasuk nasi & es teh)"
            price, kind = one * units, "paket-tempat"
        if not await repo.claim_quota(date.isoformat(), units, quota):
            continue
        o = b.order(created, [], type=kind, payment="qris", pickupTime="12:00")
        o.update(items=[{"menuId": kind, "name": desc, "price": price, "qty": 1}],
                 subtotal=price, total=price, packageDesc=desc, packageUnits=units,
                 date=date.isoformat(), courier=None, address=None)
        o["proof"] = uploads.save((PROOF, "png"))
        if delivery:
            o.update(courier="Go Send", address="Jl. Contoh No. 1, Purwokerto",
                     shippingFee=15000, total=price + 15000)
        else:
            o["people"] = units * 4
        if future:
            o.update(status="menunggu", payStatus="verifikasi" if n % 3 == 0 else "lunas")
            if n == 10:  # one delivery still waiting for its shipping fee
                o.update(status="konfirmasi-ongkir", payStatus="belum", shippingFee=None,
                         total=price, proof=None)
            o["logs"][0]["to"] = o["status"]
        if not delivery:
            r = b.reservation(date, "12:00", "menunggu" if future else "dikonfirmasi", created,
                              people=units * 4, note=desc, fromPaket=True, orderId=o["_id"])
            o["reservationId"] = r["_id"]


def table_reservations(b: Builder) -> None:
    for _ in range(60):
        ago = random.randint(1, DAYS)
        status = random.choices(["dikonfirmasi", "ditolak", "dibatalkan"], [80, 10, 10])[0]
        b.reservation((now - timedelta(days=ago)).date(), f"{random.randint(10, 19)}:00", status,
                      now - timedelta(days=ago + random.randint(1, 3)))
    for n in range(10):
        b.reservation((now + timedelta(days=1 + n % 7)).date(), f"{random.randint(10, 19)}:00",
                      "menunggu" if n % 2 else "dikonfirmasi", now - timedelta(hours=n + 1))


async def stock_history() -> int:
    """Past stock changes that end at today's stock number (the number itself is not changed)."""
    logs = []
    for item in await db.stock.find({}).to_list(None):
        after, at = item["stock"], now - timedelta(hours=2)
        for _ in range(12):
            change = -random.randint(1, 3) if random.random() < 0.7 else random.randint(2, 6)
            if after - change < 0:
                change = -change
            logs.append({"_id": f"demolog{len(logs) + 1:04}", "stockId": item["_id"], "change": change,
                         "after": after, "reason": "Belanja bahan" if change > 0 else "Dipakai masak",
                         "by": "Demo", "at": iso(at)})
            after, at = after - change, at - timedelta(days=random.randint(2, 6))
    if logs:
        await db.stock_logs.insert_many(logs)
    return len(logs)


async def main():
    if not settings.db_name.endswith("_demo"):
        raise SystemExit(f"Stopped: database is '{settings.db_name}'. Set DB_NAME=waroeng_sr_demo first.")
    menu = {m["_id"]: m for m in await repo.menu_all()}
    shop = await repo.settings_doc()
    if not menu or not shop:
        raise SystemExit("No menu yet. Run: python seed.py")
    missing = sorted({i for p in PATTERNS for i in p[0]} - set(menu))
    if missing:
        raise SystemExit(f"Menu {', '.join(missing)} not found. Run: python seed.py --reset")

    await repo.ensure_indexes()
    await remove_old_demo()
    random.seed(7)

    b = Builder(menu)
    history(b)
    await packages(b, shop["paketQuota"])
    table_reservations(b)
    live(b)

    await db.orders.insert_many(b.orders)
    await db.reservations.insert_many(b.reservations)
    used = sum(1 for o in b.orders if o["promoId"] == "p1")
    await db.promos.update_one({"_id": "p1"}, {"$inc": {"used": used}})
    # Best seller follows real sales, not the manual ticks.
    await db.recommendations.update_one({"_id": "main"}, {"$set": {"bestMode": "otomatis"}})
    logs = await stock_history()
    print(f"Added to {settings.db_name}: {len(b.orders)} orders, "
          f"{len(b.reservations)} reservations, {logs} stock changes")


asyncio.run(main())
