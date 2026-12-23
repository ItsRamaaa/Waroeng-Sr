from datetime import datetime, timedelta

from .timeutil import WIB

_TODAY = datetime.now(WIB).date()  # demo promo dates are relative to the day you seed

# Starting data, copied from the SEED_* constants in frontend/src/lib/store.tsx.
# The "_id" values keep the frontend's ids (m1, c1, p1, ...).

USERS = [  # passwords are NOT here; seed.py hashes them from .env
    {"_id": "u1", "name": "Pemilik", "username": "owner", "email": "owner@waroengsr.id", "role": "owner", "active": True},
    {"_id": "u2", "name": "Admin", "username": "admin", "email": "admin@waroengsr.id", "role": "admin", "active": True},
    {"_id": "u3", "name": "Kasir", "username": "kasir", "email": "kasir@waroengsr.id", "role": "kasir", "active": True},
    {"_id": "u4", "name": "Dapur", "username": "dapur", "email": "dapur@waroengsr.id", "role": "dapur", "active": True},
]

CATEGORIES = [
    {"_id": f"c{i + 1}", "name": name, "active": True}
    for i, name in enumerate([
        "Kambing dan Kelinci", "Bakmi Asli Jogja", "Oseng-oseng", "Ikan",
        "Ayam dan Bebek", "Kopi dan Aneka Minuman", "Cemilan",
    ])
]


def _m(id, name, category, desc, price, rec_times, best=False):
    return {"_id": id, "name": name, "category": category, "desc": desc, "price": price,
            "recTimes": rec_times, "bestSeller": best, "available": True}


MENU = [
    _m("m1", "Tengkleng Kambing", "Kambing dan Kelinci", "Khas Jogja, bumbu rempah tanpa santan", 40000, ["siang"], True),
    _m("m2", "Tongseng Kambing", "Kambing dan Kelinci", "Olahan kambing berkuah gurih", 30000, ["siang", "malam"], True),
    _m("m3", "Gulai / Sop Ikan Patin", "Ikan", "Kuah hangat, patin segar", 15000, ["siang"], True),
    _m("m4", "Nasi Goreng Kambing", "Kambing dan Kelinci", "Nasi goreng khas waroeng", 25000, ["malam"]),
    _m("m5", "Sate Kelinci", "Kambing dan Kelinci", "Sate kelinci bumbu kecap", 25000, ["malam"]),
    _m("m6", "Bakmi Godhog Jogja", "Bakmi Asli Jogja", "Bakmi rebus kuah kaldu ayam kampung", 20000, ["pagi", "malam"]),
    _m("m7", "Bakmi Goreng Jogja", "Bakmi Asli Jogja", "Bakmi goreng arang khas Jogja", 20000, ["pagi"]),
    _m("m8", "Oseng Mercon", "Oseng-oseng", "Pedas menggigit khas Jogja", 25000, ["sore"]),
    _m("m9", "Oseng Kikil", "Oseng-oseng", "Kikil empuk bumbu pedas manis", 20000, ["siang"]),
    _m("m10", "Ayam Goreng Kampung", "Ayam dan Bebek", "Ayam kampung kremes renyah", 22000, ["sore"]),
    _m("m11", "Bebek Goreng", "Ayam dan Bebek", "Bebek goreng, sambal korek", 35000, ["malam"]),
    _m("m12", "Es Teh Manis", "Kopi dan Aneka Minuman", "Segar", 5000, ["siang"]),
    _m("m13", "Kopi Tubruk", "Kopi dan Aneka Minuman", "Kopi hitam pekat", 6000, ["pagi", "sore"]),
    _m("m14", "Wedang Tape Ketan", "Kopi dan Aneka Minuman", "Hangat, manis legit", 10000, ["malam"]),
    _m("m15", "Tempe Mendoan", "Cemilan", "Mendoan hangat sambal kecap", 10000, ["sore", "pagi"]),
    _m("m16", "Pisang Goreng", "Cemilan", "Pisang kepok goreng renyah", 10000, ["sore"]),
]

PROMOS = [
    {"_id": "p1", "name": "Promo Makan Siang", "kind": "nominal", "value": 5000, "active": True, "minBelanja": 50000,
     "jamMulai": 11, "jamSelesai": 14, "tglMulai": "", "tglSelesai": "", "appliesTo": "all", "itemIds": [],
     "quota": None, "used": 0, "createdAt": "2025-01-01T00:00:00Z"},
    {"_id": "p2", "name": "Diskon Kopi Sore", "kind": "persen", "value": 10, "active": True, "minBelanja": 0,
     "jamMulai": 14, "jamSelesai": 17, "tglMulai": _TODAY.isoformat(), "tglSelesai": (_TODAY + timedelta(days=90)).isoformat(), "appliesTo": "items",
     "itemIds": ["m13"], "quota": 100, "used": 0, "createdAt": "2025-01-02T00:00:00Z"},
    {"_id": "p3", "name": "Paket Hemat Keluarga", "kind": "nominal", "value": 10000, "active": False, "minBelanja": 150000,
     "jamMulai": 9, "jamSelesai": 20, "tglMulai": "", "tglSelesai": "", "appliesTo": "all", "itemIds": [],
     "quota": None, "used": 0, "createdAt": "2025-01-03T00:00:00Z"},
]

STOCK = [
    {"_id": "s1", "name": "Daging Kambing", "unit": "kg", "stock": 12, "min": 5},
    {"_id": "s2", "name": "Ikan Patin", "unit": "kg", "stock": 3, "min": 5},
    {"_id": "s3", "name": "Gula Aren", "unit": "kg", "stock": 8, "min": 3},
    {"_id": "s4", "name": "Biji Kopi", "unit": "kg", "stock": 0, "min": 2},
]

SETTINGS = {
    "_id": "main", "qris": "/foto/qris/qris.jpeg", "acceptTakeaway": True, "acceptDinein": True, "acceptDelivery": True,
    "minDelay": 30, "paketQuota": 10, "preOrderDays": 1, "gofood": "https://gofood.co.id", "grabfood": "https://food.grab.com", "instagram": "https://instagram.com",
    "openHour": "09.00", "closeHour": "20.00", "wa": "6281229201970", "maxGuests": 30, "holdMinutes": 30, "requirePaidQris": True,
}

RECOMMENDATIONS = {
    "_id": "main", "mode": "manual", "count": 4, "hide": True,
    "rules": {
        "pagi": ["m6", "m7", "m13", "m15"],
        "siang": ["m1", "m2", "m3", "m12"],
        "sore": ["m8", "m10", "m15", "m16"],
        "malam": ["m11", "m5", "m4", "m14"],
    },
}

COUNTERS = [{"_id": "orders", "seq": 0}, {"_id": "reservations", "seq": 0}]
