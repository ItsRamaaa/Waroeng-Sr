from datetime import datetime, timedelta, timezone

from app import db as database
from test_public import client, run  # noqa: F401


def add(ids, n, paid="lunas", qty=1):
    for i in range(n):
        key = f"{'-'.join(ids)}-{paid}-{i}"
        run(database.db.orders.insert_one({
            "_id": key, "number": key, "token": key, "status": "selesai", "payStatus": paid,
            "createdAt": (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(),
            "items": [{"menuId": m, "qty": qty} for m in ids]}))


def together(client, ids):
    return [i["id"] for i in client.post("/api/recommendations/together", json={"ids": ids}).json()["items"]]


def best(client):
    return {i["id"] for i in client.get("/api/menu").json() if i["isBestSeller"]}


def test_together(client):
    add(["m1", "m2"], 4)
    assert together(client, ["m1"]) == []  # below the minimum
    add(["m1", "m2"], 1, paid="belum")
    assert together(client, ["m1"]) == []  # unpaid does not count
    add(["m1", "m3"], 6)
    add(["m1", "m2", "m4"], 1)
    add(["m5"], 10)
    assert together(client, ["m1"]) == ["m3", "m2"]
    assert together(client, ["m1", "m3"]) == ["m2"]
    run(database.db.menu.update_one({"_id": "m2"}, {"$set": {"available": False}}))
    assert together(client, ["m1", "m3"]) == []


def test_best_seller_modes(client):
    manual = best(client)
    run(database.db.recommendations.update_one({"_id": "main"}, {"$set": {"bestMode": "otomatis"}}))
    assert best(client) == manual  # no sales yet
    add(["m7"], 5)
    add(["m9"], 3, qty=3)
    add(["m10"], 20, paid="belum")
    assert best(client) == {"m7", "m9"}


def test_time_recommendation_modes(client):
    hour = datetime.now(timezone(timedelta(hours=7))).hour
    slot = "pagi" if hour < 11 else "siang" if hour < 14 else "sore" if hour < 17 else "malam"

    def recs(mode):
        run(database.db.recommendations.update_one({"_id": "main"}, {"$set": {"mode": mode}}))
        return [i["id"] for i in client.get(f"/api/recommendations?time={slot}").json()["items"]]

    manual = recs("manual")
    add(["m9"], 8)
    # createdAt is one minute ago, so skip the check in the first minute of a slot
    if datetime.now().minute > 1:
        assert recs("otomatis") == ["m9"]
    assert recs("gabungan") == manual  # 4 manual picks fill all 4 places
