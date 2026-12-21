"""Reservations: customers create, look up and cancel; staff accept or reject."""
import re
import secrets
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from . import repo
from .auth import _client_ip, require_perm
from .orders import fail, insert_unique, normalize_phone, now_iso, to_min
from .serialize import out, out_list
from .timeutil import wib_now

router = APIRouter(prefix="/reservations", tags=["reservations"])


class ReservationIn(BaseModel):
    name: str = Field(max_length=80)
    phone: str = Field(max_length=30)
    date: str
    time: str
    people: int
    note: str = Field(default="", max_length=300)


class LookupIn(BaseModel):
    code: str = Field(max_length=20)
    phone: str = Field(max_length=30)


class DecideIn(BaseModel):
    status: Literal["dikonfirmasi", "ditolak"]
    reason: str = Field(default="", max_length=300)


@router.post("", status_code=201)
async def create(body: ReservationIn):
    s = await repo.settings_doc()
    if not s:
        fail("Pengaturan belum diisi. Jalankan seed.py.", 503)
    name = body.name.strip()
    if len(name) < 2:
        fail("Nama minimal 2 karakter.")
    phone = normalize_phone(body.phone)
    if not phone:
        fail("Nomor WhatsApp tidak valid.")
    now = wib_now()
    today = now.strftime("%Y-%m-%d")
    try:
        valid = datetime.strptime(body.date, "%Y-%m-%d").strftime("%Y-%m-%d") == body.date
    except ValueError:
        valid = False
    if not valid or body.date < today:
        fail("Tanggal reservasi minimal hari ini.")
    time = to_min(body.time)
    if body.date == today and time < now.hour * 60 + now.minute:
        fail("Jam reservasi hari ini tidak boleh lebih awal dari jam sekarang.")
    if not to_min(s["openHour"]) <= time <= to_min(s["closeHour"]):
        fail(f"Jam reservasi harus dalam jam buka {s['openHour']}–{s['closeHour']}.")
    if not 1 <= body.people <= s["maxGuests"]:
        fail(f"Jumlah tamu 1 sampai {s['maxGuests']} orang.")
    res = {"_id": secrets.token_hex(12), "name": name, "phone": phone, "date": body.date, "time": body.time,
           "people": body.people, "note": body.note, "status": "menunggu", "createdAt": now_iso()}
    await insert_unique(repo.insert_reservation, res, "code", lambda n: f"RSV-{n}")
    return out(res)


async def find_own(body: LookupIn, request: Request) -> dict:
    """Code + last 4 phone digits, with a limit on wrong guesses."""
    key = f"resv:{_client_ip(request)}"
    if await repo.fail_count(key, 15) >= 10:
        fail("Terlalu banyak percobaan. Coba lagi dalam 15 menit.", 429)
    number = re.sub(r"\D", "", body.code)
    last4 = re.sub(r"\D", "", body.phone)[-4:]
    r = await repo.reservation_by_code(f"RSV-{number}") if number else None
    if not r or len(last4) != 4 or not r["phone"].endswith(last4):
        await repo.record_fail(key)
        fail("Reservasi tidak ditemukan.", 404)
    return r


@router.post("/lookup")
async def lookup(body: LookupIn, request: Request):
    return out(await find_own(body, request))


@router.post("/cancel")
async def cancel(body: LookupIn, request: Request):
    r = await find_own(body, request)
    if r["status"] not in ("menunggu", "dikonfirmasi"):
        fail("Reservasi ini tidak bisa dibatalkan.")
    if r.get("fromPaket"):
        fail("Reservasi ini bagian dari pesanan paket. Batalkan lewat halaman status pesanan.")
    if not await repo.update_if("reservations", r["_id"], {"status": "dibatalkan"}, {"status": r["status"]}):
        fail("Reservasi baru saja berubah. Muat ulang halaman.", 409)
    return out(await repo.get_one("reservations", r["_id"]))


@router.get("")
async def list_all(user: dict = Depends(require_perm("reservasi"))):
    return out_list(await repo.find_all("reservations", "createdAt"))


@router.post("/{res_id}/decide")
async def decide(res_id: str, body: DecideIn, user: dict = Depends(require_perm("reservasi"))):
    changes = {"status": body.status}
    if body.status == "ditolak":
        changes["rejectReason"] = body.reason.strip()
    if not await repo.update_if("reservations", res_id, changes, {"status": "menunggu"}):
        fail("Hanya reservasi berstatus Menunggu yang bisa diputuskan.")
    return out(await repo.get_one("reservations", res_id))
