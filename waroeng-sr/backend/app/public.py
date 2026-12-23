"""Public read endpoints (no login): menu, categories, promos, settings, recommendations."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from . import repo
from .serialize import out, out_list
from .timeutil import SLOTS, period_now, slot_of_hour, wib_hour_of, wib_today

router = APIRouter(tags=["public"])


@router.get("/menu")
async def get_menu():
    # All items, including unavailable ones: the site shows those as "habis".
    return out_list(await menu_with_best())


BEST_TOP, BEST_DAYS, BEST_MIN = 3, 30, 5
PAIR_DAYS, PAIR_MIN, PAIR_TOP = 180, 5, 3


def days_ago(days: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


async def menu_with_best() -> list[dict]:
    """Adds isBestSeller: what customers see. bestSeller stays the admin's manual tick.
    Also adds salesRank (1 = sold the most in the last BEST_DAYS days, None = too few sales)."""
    menu = await repo.menu_all()
    rec = await repo.recommendation_doc() or {}
    best = {m["_id"] for m in menu if m.get("bestSeller")}
    counts: dict[str, int] = {}
    for o in await repo.orders_since(days_ago(BEST_DAYS)):
        if o.get("payStatus") != "lunas":
            continue
        for it in o["items"]:
            counts[it["menuId"]] = counts.get(it["menuId"], 0) + it["qty"]
    sold = [m["_id"] for m in menu if m["available"] and counts.get(m["_id"], 0) >= BEST_MIN]
    ranked = sorted(sold, key=lambda i: -counts[i])
    rank = {i: n for n, i in enumerate(ranked, 1)}
    # not enough sales yet: keep the manual ticks
    if rec.get("bestMode") == "otomatis" and ranked:
        best = set(ranked[:BEST_TOP])
    return [{**m, "isBestSeller": m["_id"] in best, "salesRank": rank.get(m["_id"])} for m in menu]


class CartIds(BaseModel):
    ids: list[str] = Field(max_length=100)


@router.post("/recommendations/together")
async def together(body: CartIds):
    """Association rules (one item -> one item) from paid orders."""
    menu = await menu_with_best()
    known = {m["_id"] for m in menu}
    baskets = []
    for o in await repo.orders_since(days_ago(PAIR_DAYS)):
        if o.get("payStatus") == "lunas":
            basket = {it["menuId"] for it in o["items"]} & known  # packages drop out
            if basket:
                baskets.append(basket)
    cart = set(body.ids) & known
    scores: dict[str, float] = {}
    for a in cart:
        with_a = [b for b in baskets if a in b]
        for m in menu:
            c = m["_id"]
            if c in cart or not m["available"]:
                continue
            both = sum(1 for b in with_a if c in b)
            if both < PAIR_MIN:
                continue
            confidence = both / len(with_a)
            support_c = sum(1 for b in baskets if c in b) / len(baskets)
            if confidence / support_c > 1:  # lift: more often than by chance
                scores[c] = max(scores.get(c, 0), confidence)
    top = sorted(scores, key=lambda i: -scores[i])[:PAIR_TOP]
    by_id = {m["_id"]: m for m in menu}
    return {"items": out_list([by_id[i] for i in top])}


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
    data = {k: v for k, v in s.items() if k != "_id"}
    if "instagram" not in data:
        data["instagram"] = ""
        await repo.update_if("settings", "main", {"instagram": ""})
    return data


async def recommend(t: str) -> list[dict]:
    """Port of recommend() in store.tsx."""
    rec = await repo.recommendation_doc() or {}
    mode, count, hide = rec.get("mode", "manual"), rec.get("count", 4), rec.get("hide", True)
    menu = await menu_with_best()
    by_id = {m["_id"]: m for m in menu}

    def show(m: dict) -> bool:
        return (not hide) or m["available"]

    manual = [by_id[i] for i in rec.get("rules", {}).get(t, []) if i in by_id and show(by_id[i])]
    if not manual:
        manual = [m for m in menu if m["isBestSeller"] and show(m)]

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
