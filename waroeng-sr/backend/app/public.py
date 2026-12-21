"""Public read endpoints (no login): menu, categories, promos, settings, recommendations."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query

from . import repo
from .serialize import out, out_list
from .timeutil import SLOTS, period_now, slot_of_hour, wib_hour_of, wib_today

router = APIRouter(tags=["public"])


@router.get("/menu")
async def get_menu():
    # All items, including unavailable ones: the site shows those as "habis".
    return out_list(await repo.menu_all())


@router.get("/categories")
async def get_categories():
    return out_list(await repo.categories_active())


@router.get("/promos")
async def get_promos():
    """Promos worth showing as a banner: active, inside the date window, quota not used up."""
    today = wib_today()
    result = []
    for p in await repo.promos_active():
        if p.get("tglMulai") and today < p["tglMulai"]:
            continue
        if p.get("tglSelesai") and today > p["tglSelesai"]:
            continue
        if p.get("quota") is not None and p.get("used", 0) >= p["quota"]:
            continue
        result.append(p)
    return out_list(sorted(result, key=lambda p: p["createdAt"]))


@router.get("/settings")
async def get_settings():
    s = await repo.settings_doc()
    if not s:
        raise HTTPException(503, "Pengaturan belum diisi. Jalankan seed.py.")
    return {k: v for k, v in s.items() if k != "_id"}


async def recommend(t: str) -> list[dict]:
    """Port of recommend() in store.tsx."""
    rec = await repo.recommendation_doc() or {}
    mode, count, hide = rec.get("mode", "manual"), rec.get("count", 4), rec.get("hide", True)
    menu = await repo.menu_all()
    by_id = {m["_id"]: m for m in menu}

    def show(m: dict) -> bool:
        return (not hide) or m["available"]

    manual = [by_id[i] for i in rec.get("rules", {}).get(t, []) if i in by_id and show(by_id[i])]
    if not manual:
        manual = [m for m in menu if m.get("bestSeller") and show(m)]

    # Sales of the same time slot in the last 28 days (cancelled orders do not count).
    since = (datetime.now(timezone.utc) - timedelta(days=28)).isoformat()
    counts: dict[str, int] = {}
    total = 0
    for o in await repo.orders_since(since):
        if slot_of_hour(wib_hour_of(o["createdAt"])) != t:
            continue
        for it in o["items"]:
            if it["menuId"] in by_id:
                counts[it["menuId"]] = counts.get(it["menuId"], 0) + it["qty"]
                total += it["qty"]
    auto = sorted((m for m in menu if counts.get(m["_id"]) and show(m)), key=lambda m: -counts[m["_id"]])

    if mode == "manual":
        chosen = manual
    elif mode == "otomatis":
        chosen = auto if total >= 5 else manual
    else:  # gabungan: manual first, then automatic ones not already listed
        ids = {m["_id"] for m in manual}
        chosen = manual + [m for m in auto if m["_id"] not in ids]
    return chosen[:count]


@router.get("/recommendations")
async def get_recommendations(time: str | None = Query(default=None)):
    t = time or period_now()
    if t not in SLOTS:
        raise HTTPException(422, "time harus salah satu dari: pagi, siang, sore, malam.")
    return {"time": t, "items": out_list(await recommend(t))}
