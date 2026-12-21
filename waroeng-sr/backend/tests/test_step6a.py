from test_orders import NOON, TOMORROW, client, run, send  # noqa: F401
from test_staff_orders import login

import pytest

from app import db as database
from app import reservations

PROMO = {"name": "Tes", "kind": "persen", "value": 10, "jamMulai": 0, "jamSelesai": 24}


@pytest.fixture(autouse=True)
def frozen_clock(monkeypatch):
    monkeypatch.setattr(reservations, "wib_now", lambda: NOON)


def book(c, **over):
    return c.post("/api/reservations", json={
        "name": "Siti", "phone": "081234567890", "date": TOMORROW, "time": "12:00", "people": 4, **over})


def test_reservation_rules(client):
    assert book(client).status_code == 201
    assert book(client, phone="1").status_code == 400
    assert book(client, date="2000-01-01").status_code == 400
    assert book(client, date=NOON.strftime("%Y-%m-%d"), time="11:00").status_code == 400
    assert book(client, people=0).status_code == 400
    assert book(client, people=10_000).status_code == 400


def test_reservation_cancel_and_decide(client):
    a, b = book(client).json(), book(client).json()
    own = {"code": a["code"], "phone": "7890"}
    assert client.post("/api/reservations/cancel", json={**own, "phone": "0000"}).status_code == 404
    assert client.post("/api/reservations/cancel", json=own).json()["status"] == "dibatalkan"
    assert client.post("/api/reservations/cancel", json=own).status_code == 400
    assert client.get("/api/reservations").status_code == 401
    login(client, "admin")
    url = f"/api/reservations/{b['id']}/decide"
    assert client.post(url, json={"status": "dikonfirmasi"}).json()["status"] == "dikonfirmasi"
    assert client.post(url, json={"status": "ditolak"}).status_code == 400


@pytest.mark.parametrize("role", ["owner", "kasir", "dapur"])
def test_only_admin_manages(client, role):
    login(client, role)
    for path in ("/api/reservations", "/api/stock", "/api/promos/all", "/api/categories/all"):
        assert client.get(path).status_code == 403
    assert client.post("/api/promos", json=PROMO).status_code == 403


def test_menu_and_category(client):
    login(client, "admin")
    cat = client.post("/api/categories", json={"name": "Baru"}).json()
    body = {"name": "Menu Tes", "category": cat["name"], "price": 1000}
    m = client.post("/api/menu", json=body)
    assert m.status_code == 201
    assert client.post("/api/menu", json={**body, "name": "menu tes"}).status_code == 400
    assert client.post("/api/menu", json={**body, "name": "X", "category": "none"}).status_code == 400
    assert client.post("/api/menu", json={**body, "name": "Y", "price": 0}).status_code == 422
    url = f"/api/menu/{m.json()['id']}"
    assert client.put(url, json={**body, "price": 2000}).json()["price"] == 2000
    client.put(f"/api/categories/{cat['id']}", json={"name": "Ganti"})
    assert [x["category"] for x in client.get("/api/menu").json() if x["name"] == "Menu Tes"] == ["Ganti"]
    assert client.delete(url).status_code == 204
    assert client.delete(url).status_code == 404


def test_seeded_menu_can_be_edited(client):
    login(client, "admin")
    m = next(x for x in client.get("/api/menu").json() if x["id"] == "m1")
    body = {k: v for k, v in m.items() if k != "id"}
    assert client.put("/api/menu/m1", json={**body, "available": False}).status_code == 200


def test_promo_rules_and_used_is_kept(client):
    send(client)
    login(client, "admin")
    assert client.post("/api/promos", json={**PROMO, "value": 101}).status_code == 400
    assert client.post("/api/promos", json={**PROMO, "jamSelesai": 0}).status_code == 400
    assert client.post("/api/promos", json={**PROMO, "appliesTo": "items"}).status_code == 400
    assert client.post("/api/promos", json=PROMO).json()["used"] == 0
    assert client.put("/api/promos/p1", json={**PROMO, "used": 99}).json()["used"] == 1


def test_stock_adjust_and_logs(client):
    login(client, "admin")
    s = client.post("/api/stock", json={"name": "Tes", "unit": "kg", "stock": 5, "min": 1}).json()
    url = f"/api/stock/{s['id']}"
    assert client.post(f"{url}/adjust", json={"change": 0, "reason": "x"}).status_code == 400
    assert client.post(f"{url}/adjust", json={"change": 1, "reason": " "}).status_code == 400
    assert client.post(f"{url}/adjust", json={"change": -9, "reason": "pakai"}).json()["stock"] == 0
    logs = [x for x in client.get("/api/stock/logs").json() if x["stockId"] == s["id"]]
    assert [x["after"] for x in logs] == [0, 5]
    assert client.delete(url).status_code == 204
