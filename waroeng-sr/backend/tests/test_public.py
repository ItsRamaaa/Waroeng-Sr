import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import seed
from app import db as database
from app.main import app


@pytest.fixture()
def client(monkeypatch):
    mock = AsyncMongoMockClient()["test"]
    asyncio.run(seed.seed(mock))
    monkeypatch.setattr(database, "db", mock)
    return TestClient(app)


def run(coro):
    return asyncio.run(coro)


def test_menu_has_16_items_with_id_not_underscore(client):
    items = client.get("/api/menu").json()
    assert len(items) == 16
    assert items[0]["id"] and "_id" not in items[0]


def test_menu_includes_unavailable_items(client):
    run(database.db.menu.update_one({"_id": "m1"}, {"$set": {"available": False}}))
    m1 = next(i for i in client.get("/api/menu").json() if i["id"] == "m1")
    assert m1["available"] is False


def test_categories_only_active(client):
    assert len(client.get("/api/categories").json()) == 7
    run(database.db.categories.update_one({"_id": "c1"}, {"$set": {"active": False}}))
    assert len(client.get("/api/categories").json()) == 6


def test_promos_banner_rules(client):
    names = [p["name"] for p in client.get("/api/promos").json()]
    assert "Promo Makan Siang" in names and "Diskon Kopi Sore" in names
    assert "Paket Hemat Keluarga" not in names  # inactive
    run(database.db.promos.update_one({"_id": "p2"}, {"$set": {"quota": 100, "used": 100}}))
    assert "Diskon Kopi Sore" not in [p["name"] for p in client.get("/api/promos").json()]
    run(database.db.promos.update_one({"_id": "p1"}, {"$set": {"tglSelesai": "2020-01-01"}}))
    assert "Promo Makan Siang" not in [p["name"] for p in client.get("/api/promos").json()]


def test_settings_public(client):
    s = client.get("/api/settings").json()
    assert s["minDelay"] == 30 and s["openHour"] == "09.00" and "id" not in s and "_id" not in s


def test_recommendations_manual_and_default_time(client):
    r = client.get("/api/recommendations?time=siang").json()
    assert r["time"] == "siang"
    assert [i["id"] for i in r["items"]] == ["m1", "m2", "m3", "m12"]
    assert client.get("/api/recommendations").json()["time"] in ("pagi", "siang", "sore", "malam")


def test_recommendations_bad_time(client):
    assert client.get("/api/recommendations?time=subuh").status_code == 422


def test_recommendations_hide_unavailable_and_empty_falls_back_to_bestseller(client):
    run(database.db.menu.update_one({"_id": "m1"}, {"$set": {"available": False}}))
    ids = [i["id"] for i in client.get("/api/recommendations?time=siang").json()["items"]]
    assert "m1" not in ids
    run(database.db.recommendations.update_one({"_id": "main"}, {"$set": {"rules.pagi": []}}))
    ids = [i["id"] for i in client.get("/api/recommendations?time=pagi").json()["items"]]
    assert ids == ["m2", "m3"]  # best sellers; m1 is unavailable and hidden


def _sale(menu_id, qty, hour_wib):
    t = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=1)
    t = t + timedelta(hours=hour_wib - 7)  # WIB hour -> UTC
    return {"_id": f"o{menu_id}{hour_wib}", "status": "selesai", "createdAt": t.isoformat(),
            "items": [{"menuId": menu_id, "qty": qty}]}


def test_recommendations_otomatis_needs_5_portions_then_uses_sales(client):
    run(database.db.recommendations.update_one({"_id": "main"}, {"$set": {"mode": "otomatis"}}))
    run(database.db.orders.insert_one(_sale("m9", 3, 12)))  # only 3 portions: still manual
    assert [i["id"] for i in client.get("/api/recommendations?time=siang").json()["items"]][0] == "m1"
    run(database.db.orders.insert_one(_sale("m12", 4, 13)))  # now 7 portions: automatic
    assert [i["id"] for i in client.get("/api/recommendations?time=siang").json()["items"]] == ["m12", "m9"]


def test_recommendations_ignore_cancelled_and_other_slots(client):
    run(database.db.recommendations.update_one({"_id": "main"}, {"$set": {"mode": "gabungan"}}))
    cancelled = _sale("m16", 9, 12); cancelled["status"] = "dibatalkan"; cancelled["_id"] = "x1"
    run(database.db.orders.insert_many([cancelled, _sale("m15", 9, 20)]))
    ids = [i["id"] for i in client.get("/api/recommendations?time=siang").json()["items"]]
    assert "m16" not in ids and "m15" not in ids
