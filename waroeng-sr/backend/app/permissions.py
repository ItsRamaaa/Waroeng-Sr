# Copied from PERMS in frontend/src/lib/store.tsx. Keep the two in sync.
PERMS: dict[str, list[str]] = {
    "dashboard": ["owner", "admin"],
    "pesanan": ["admin", "kasir"],
    "pesanan.kelola": ["admin"],
    "bayar": ["admin", "kasir"],
    "proses": ["admin", "kasir", "dapur"],
    "kasir": ["kasir"],
    "dapur": ["dapur"],
    "reservasi": ["admin"],
    "menu": ["admin"],
    "promo": ["admin"],
    "rekomendasi": ["admin"],
    "stok": ["admin"],
    "laporan": ["owner"],
    "pengaturan": ["admin"],
    "pengguna": ["owner"],
}


def has_perm(role: str, perm: str) -> bool:
    return role in PERMS.get(perm, [])
