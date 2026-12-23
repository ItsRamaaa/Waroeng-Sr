"""Admin changes to restaurant settings, the QRIS image, and recommendation rules."""
import secrets
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import repo, uploads
from .auth import require_perm
from .config import settings
from .orders import fail

router = APIRouter(tags=["settings"])
settings_user = Depends(require_perm("pengaturan"))
rec_user = Depends(require_perm("rekomendasi"))

HOUR = r"^([01]\d|2[0-3])[.:][0-5]\d$"
LINK = r"^(https?://\S+)?$"


class SettingsIn(BaseModel):
    # "qris" is not here on purpose: only the upload route below can change it.
    acceptTakeaway: bool
    acceptDinein: bool
    acceptDelivery: bool
    minDelay: int = Field(ge=0, le=1440)
    paketQuota: int = Field(ge=1, le=1000)
    preOrderDays: int = Field(ge=1, le=60)
    gofood: str = Field(max_length=500, pattern=LINK)
    grabfood: str = Field(max_length=500, pattern=LINK)
    instagram: str = Field(default="", max_length=500, pattern=LINK)
    openHour: str = Field(pattern=HOUR)
    closeHour: str = Field(pattern=HOUR)
    wa: str = Field(pattern=r"^\d{8,15}$")
    maxGuests: int = Field(ge=1, le=1000)
    holdMinutes: int = Field(ge=0, le=1440)
    requirePaidQris: bool


async def current_settings() -> dict:
    doc = await repo.get_one("settings", "main")
    if not doc:
        fail("Pengaturan belum diisi. Jalankan seed.py.", 503)
    data = {k: v for k, v in doc.items() if k != "_id"}
    if "instagram" not in data:
        data["instagram"] = ""
        await repo.update_if("settings", "main", {"instagram": ""})
    return data


@router.put("/settings")
async def save_settings(body: SettingsIn, _: dict = settings_user):
    data = body.model_dump()
    for key in ("openHour", "closeHour"):
        data[key] = data[key].replace(":", ".")
    if data["openHour"] >= data["closeHour"]:
        fail("Jam buka harus lebih awal dari jam tutup.")
    await current_settings()
    await repo.update_if("settings", "main", data)
    return await current_settings()


def qris_folder() -> Path:
    return Path(settings.upload_dir) / "qris"


@router.post("/settings/qris")
async def upload_qris(file: UploadFile = File(...), _: dict = settings_user):
    data, ext = await uploads.read_image(file)
    await current_settings()
    folder = qris_folder()
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(16)}.{ext}"
    (folder / name).write_bytes(data)
    await repo.update_if("settings", "main", {"qris": f"/api/settings/qris/{name}"})
    return await current_settings()


@router.get("/settings/qris/{name}")
async def qris_image(name: str):
    # Public, because customers must see it. Only our own generated names are accepted.
    stem, _, ext = name.partition(".")
    path = qris_folder() / name
    if len(stem) != 32 or not stem.isalnum() or ext not in ("jpg", "png", "webp") or not path.is_file():
        fail("Gambar tidak ditemukan.", 404)
    return FileResponse(path)


class Rules(BaseModel):
    pagi: list[str]
    siang: list[str]
    sore: list[str]
    malam: list[str]


class RecIn(BaseModel):
    mode: Literal["manual", "otomatis", "gabungan"]
    count: int = Field(ge=1, le=8)
    hide: bool
    rules: Rules
    bestMode: Literal["manual", "otomatis"] = "manual"


async def current_rules() -> dict:
    doc = await repo.get_one("recommendations", "main")
    if not doc:
        fail("Aturan rekomendasi belum diisi. Jalankan seed.py.", 503)
    return {k: v for k, v in doc.items() if k != "_id"}


@router.get("/recommendations/rules")
async def get_rules(_: dict = rec_user):
    return await current_rules()


@router.put("/recommendations/rules")
async def save_rules(body: RecIn, _: dict = rec_user):
    data = body.model_dump()
    known = {m["_id"] for m in await repo.find_all("menu")}
    # Drop deleted or unknown menu ids and duplicates, keeping the order.
    data["rules"] = {slot: list(dict.fromkeys(i for i in ids if i in known))
                     for slot, ids in data["rules"].items()}
    await current_rules()
    await repo.update_if("recommendations", "main", data)
    return await current_rules()
