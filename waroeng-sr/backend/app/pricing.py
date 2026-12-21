"""Menu prices, promo choice (port of quote()) and package prices."""
import math

from . import repo
from .timeutil import wib_now

UNGGAS = ("Ayam", "Entok", "Bebek")
# From PesanPaketPage.tsx. The server decides the price; the browser never sends one.
SIZE_TEMPAT = {"ons": ("7–9 ons", 125000), "kg": ("1–1,2 kg", 150000)}
HANTARAN = {"ons": (85000, 160000, 225000), "kg": (115000, 220000, 315000)}


def promo_valid_now(p: dict) -> bool:
    now = wib_now()
    today = now.strftime("%Y-%m-%d")
    return bool(
        p.get("active")
        and (not p.get("tglMulai") or today >= p["tglMulai"])
        and (not p.get("tglSelesai") or today <= p["tglSelesai"])
        and p["jamMulai"] <= now.hour < p["jamSelesai"]
        and (p.get("quota") is None or p.get("used", 0) < p["quota"])
    )


async def quote(lines: list[tuple[dict, int]]) -> dict:
    """lines = [(menu item, qty)]. One promo only: the biggest discount, oldest wins a tie."""
    subtotal = sum(m["price"] * q for m, q in lines)
    best, discount = None, 0
    for p in sorted(await repo.promos_active(), key=lambda p: p["createdAt"]):
        if not promo_valid_now(p) or subtotal < p["minBelanja"]:
            continue
        base = subtotal if p["appliesTo"] == "all" else sum(
            m["price"] * q for m, q in lines if m["_id"] in p["itemIds"])
        if base <= 0:
            continue
        cut = p["value"] if p["kind"] == "nominal" else math.floor(base * p["value"] / 100)
        cut = min(cut, base)
        if best is None or cut > discount:
            best, discount = p, cut
    return {"subtotal": subtotal, "discount": discount, "promo": best, "total": subtotal - discount}
