"""Staff management of menu, categories, promos and stock."""
import secrets
from datetime import datetime
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import repo, uploads
from .auth import require_perm
from .config import settings
from .orders import fail, now_iso
from .serialize import out, out_list

router = APIRouter(tags=["catalog admin"])
menu_user = Depends(require_perm("menu"))
promo_user = Depends(require_perm("promo"))
stock_user = Depends(require_perm("stok"))


def new_id() -> str:
    return secrets.token_hex(8)


async def must_get(coll: str, doc_id: str) -> dict:
    doc = await repo.get_one(coll, doc_id)
    if not doc:
        fail("Data tidak ditemukan.", 404)
    return doc


async def unique_name(coll: str, name: str, own_id: str | None, message: str) -> str:
    name = name.strip()
    if not name:
        fail("Nama wajib diisi.")
    for d in await repo.find_all(coll):
        if d["_id"] != own_id and d["name"].strip().lower() == name.lower():
            fail(message)
    return name


async def save(coll: str, doc_id: str | None, data: dict, extra_new: dict | None = None) -> dict:
    """Create when doc_id is None, otherwise change that document."""
    if doc_id is None:
        doc_id = new_id()
        await repo.insert_one(coll, {"_id": doc_id, **data, **(extra_new or {})})
    else:
        await repo.update_if(coll, doc_id, data)
    return out(await repo.get_one(coll, doc_id))


async def remove(coll: str, doc_id: str) -> None:
    if not await repo.delete_one(coll, doc_id):
        fail("Data tidak ditemukan.", 404)


# --- menu and categories
class MenuIn(BaseModel):
    name: str = Field(max_length=100)
    category: str
    desc: str = Field(default="", max_length=500)
    price: int = Field(gt=0, le=10_000_000)
    bestSeller: bool = False
    available: bool = True
    recTimes: list[Literal["pagi", "siang", "sore", "malam"]] = []
    photo: str | None = Field(default=None, max_length=500)  # a path or link, not a file


class CategoryIn(BaseModel):
    name: str = Field(max_length=60)
    active: bool = True


async def save_menu(doc_id: str | None, body: MenuIn) -> dict:
    data = body.model_dump()
    data["name"] = await unique_name("menu", body.name, doc_id, "Nama menu sudah ada.")
    # A menu item stores the category NAME (as the frontend does).
    if not any(c["name"] == body.category for c in await repo.find_all("categories")):
        fail("Kategori tidak ditemukan.")
    return await save("menu", doc_id, data)


def photo_folder() -> Path:
    return Path(settings.upload_dir) / "menu"


@router.post("/menu/photo", status_code=201)
async def upload_menu_photo(file: UploadFile = File(...), user: dict = menu_user):
    data, ext = await uploads.read_image(file)
    folder = photo_folder()
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(16)}.{ext}"
    (folder / name).write_bytes(data)
    return {"path": f"/api/menu/photo/{name}"}


@router.get("/menu/photo/{name}")
async def menu_photo(name: str):
    # Public, because customers must see it. Only our own generated names are accepted.
    stem, _, ext = name.partition(".")
    path = photo_folder() / name
    if len(stem) != 32 or not stem.isalnum() or ext not in ("jpg", "png", "webp") or not path.is_file():
        fail("Gambar tidak ditemukan.", 404)
    return FileResponse(path)


@router.post("/menu", status_code=201)
async def add_menu(body: MenuIn, user: dict = menu_user):
    return await save_menu(None, body)


@router.put("/menu/{menu_id}")
async def edit_menu(menu_id: str, body: MenuIn, user: dict = menu_user):
    await must_get("menu", menu_id)
    return await save_menu(menu_id, body)


@router.delete("/menu/{menu_id}", status_code=204)
async def delete_menu(menu_id: str, user: dict = menu_user):
    await remove("menu", menu_id)


@router.get("/categories/all")
async def all_categories(user: dict = menu_user):
    return out_list(await repo.find_all("categories"))


@router.post("/categories", status_code=201)
async def add_category(body: CategoryIn, user: dict = menu_user):
    name = await unique_name("categories", body.name, None, "Kategori sudah ada.")
    return await save("categories", None, {"name": name, "active": body.active})


@router.put("/categories/{cat_id}")
async def edit_category(cat_id: str, body: CategoryIn, user: dict = menu_user):
    old = await must_get("categories", cat_id)
    name = await unique_name("categories", body.name, cat_id, "Kategori sudah ada.")
    result = await save("categories", cat_id, {"name": name, "active": body.active})
    if name != old["name"]:
        await repo.rename_menu_category(old["name"], name)
    return result


# --- promos ("used" and "createdAt" belong to the server)
class PromoIn(BaseModel):
    name: str = Field(max_length=100)
    kind: Literal["nominal", "persen"]
    value: int = Field(gt=0, le=10_000_000)
    active: bool = True
    minBelanja: int = Field(default=0, ge=0)
    jamMulai: int = Field(ge=0, le=24)
    jamSelesai: int = Field(ge=0, le=24)
    tglMulai: str = ""
    tglSelesai: str = ""
    appliesTo: Literal["all", "items"] = "all"
    itemIds: list[str] = []
    quota: int | None = Field(default=None, ge=1)


def check_promo(p: PromoIn) -> dict:
    if not p.name.strip():
        fail("Isi nama promo.")
    if p.kind == "persen" and p.value > 100:
        fail("Persen maksimal 100.")
    if p.jamSelesai <= p.jamMulai:
        fail("Jam selesai harus setelah jam mulai.")
    for d in (p.tglMulai, p.tglSelesai):
        if d:
            try:
                ok = datetime.strptime(d, "%Y-%m-%d").strftime("%Y-%m-%d") == d
            except ValueError:
                ok = False
            if not ok:
                fail("Format tanggal tidak valid.")
    if p.tglMulai and p.tglSelesai and p.tglSelesai < p.tglMulai:
        fail("Tanggal selesai harus setelah tanggal mulai.")
    if p.appliesTo == "items" and not p.itemIds:
        fail("Pilih minimal satu menu.")
    return {**p.model_dump(), "name": p.name.strip()}


@router.get("/promos/all")
async def all_promos(user: dict = promo_user):
    return out_list(await repo.find_all("promos", "createdAt"))


@router.post("/promos", status_code=201)
async def add_promo(body: PromoIn, user: dict = promo_user):
    return await save("promos", None, check_promo(body), {"used": 0, "createdAt": now_iso()})


@router.put("/promos/{promo_id}")
async def edit_promo(promo_id: str, body: PromoIn, user: dict = promo_user):
    await must_get("promos", promo_id)
    return await save("promos", promo_id, check_promo(body))


@router.delete("/promos/{promo_id}", status_code=204)
async def delete_promo(promo_id: str, user: dict = promo_user):
    await remove("promos", promo_id)


# --- stock
class StockIn(BaseModel):
    name: str = Field(max_length=100)
    unit: str = Field(min_length=1, max_length=20)
    stock: float = Field(ge=0, le=1_000_000, allow_inf_nan=False)
    min: float = Field(ge=0, le=1_000_000, allow_inf_nan=False)


class AdjustIn(BaseModel):
    change: float = Field(ge=-1_000_000, le=1_000_000, allow_inf_nan=False)
    reason: str = Field(max_length=200)


async def log_stock(stock_id: str, change: float, after: float, reason: str, user: dict) -> None:
    await repo.insert_one("stock_logs", {"_id": new_id(), "stockId": stock_id, "change": change,
                                         "after": after, "reason": reason, "by": user["name"], "at": now_iso()})


@router.get("/stock")
async def all_stock(user: dict = stock_user):
    return out_list(await repo.find_all("stock"))


@router.get("/stock/logs")
async def stock_logs(user: dict = stock_user):
    return out_list(await repo.find_all("stock_logs", "at", 500))


@router.post("/stock", status_code=201)
async def add_stock(body: StockIn, user: dict = stock_user):
    name = await unique_name("stock", body.name, None, "Bahan sudah ada.")
    item = await save("stock", None, {**body.model_dump(), "name": name})
    await log_stock(item["id"], body.stock, body.stock, "Bahan baru", user)
    return item


@router.put("/stock/{stock_id}")
async def edit_stock(stock_id: str, body: StockIn, user: dict = stock_user):
    old = await must_get("stock", stock_id)
    name = await unique_name("stock", body.name, stock_id, "Bahan sudah ada.")
    item = await save("stock", stock_id, {**body.model_dump(), "name": name})
    if old["stock"] != body.stock:
        await log_stock(stock_id, round(body.stock - old["stock"], 3), body.stock, "Ubah data bahan", user)
    return item


@router.post("/stock/{stock_id}/adjust")
async def adjust_stock(stock_id: str, body: AdjustIn, user: dict = stock_user):
    if not body.change:
        fail("Perubahan jumlah tidak boleh 0.")
    reason = body.reason.strip()
    if not reason:
        fail("Alasan wajib diisi.")
    for _ in range(5):  # redo if someone else changed the number at the same moment
        old = await must_get("stock", stock_id)
        after = max(0, round(old["stock"] + body.change, 3))
        if await repo.update_if("stock", stock_id, {"stock": after}, {"stock": old["stock"]}):
            await log_stock(stock_id, body.change, after, reason, user)
            return out(await repo.get_one("stock", stock_id))
    fail("Stok sedang diubah orang lain, coba lagi.", 409)


@router.delete("/stock/{stock_id}", status_code=204)
async def delete_stock(stock_id: str, user: dict = stock_user):
    await remove("stock", stock_id)
