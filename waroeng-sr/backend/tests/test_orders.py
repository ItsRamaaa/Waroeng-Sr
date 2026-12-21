import asyncio
import json
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import seed
from app import db as database
from app import orders, pricing, repo
from app.config import settings
from app.main import app
from app.timeutil import WIB

NOON = datetime.now(WIB).replace(hour=12, minute=0, second=0, microsecond=0)
TOMORROW = (NOON + timedelta(days=1)).strftime("%Y-%m-%d")
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100


def run(coro):
    return asyncio.run(coro)


@pytest.fixture()
def client(monkeypatch, tmp_path):
    mock = AsyncMongoMockClient()["test"]
    run(seed.seed(mock))
    monkeypatch.setattr(database, "db", mock)
    run(repo.ensure_indexes())
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    # Freeze the clock at 12:00 WIB so the tests pass at any time of day.
    monkeypatch.setattr(orders, "wib_now", lambda: NOON)
    monkeypatch.setattr(pricing, "wib_now", lambda: NOON)
    return TestClient(app)


def send(c, proof=None, **over):
    body = {"type": "bawa-pulang", "payment": "kasir", "name": "Budi", "phone": "081234567890",
            "items": [{"menuId": "m1", "qty": 2}], **over}
    files = {"proof": ("a.png", proof, "image/png")} if proof else None
    return c.post("/api/orders", data={"data": json.dumps(body)}, files=files)


def package(**over):
    return {"type": "paket-tempat", "items": [], "pkg": {"date": TOMORROW, "time": "12:00", **over}}


def used(promo="p1"):
    return run(database.db.promos.find_one({"_id": promo}))["used"]


def test_quote_applies_lunch_promo(client):
    q = client.post("/api/orders/quote", json={"items": [{"menuId": "m1", "qty": 2}]}).json()
    assert (q["subtotal"], q["discount"], q["total"], q["promo"]["id"]) == (80000, 5000, 75000, "p1")


def test_biggest_discount_wins(client):
    run(database.db.promos.update_one({"_id": "p3"}, {"$set": {"active": True, "minBelanja": 0}}))
    q = client.post("/api/orders/quote", json={"items": [{"menuId": "m1", "qty": 2}]}).json()
    assert q["promo"]["id"] == "p3" and q["discount"] == 10000


def test_create_counts_promo_and_normalizes_phone(client):
    r = send(client)
    assert r.status_code == 201
    o = r.json()
    assert o["total"] == 75000 and o["phone"] == "6281234567890" and o["status"] == "menunggu"
    assert 1000 <= o["number"] <= 9999 and used() == 1


def test_validation(client):
    assert send(client, name="B").status_code == 400
    assert send(client, phone="123").status_code == 400
    assert send(client, items=[]).status_code == 400
    assert send(client, items=[{"menuId": "m1", "qty": 51}]).status_code == 422
    assert send(client, items=[{"menuId": "m1", "qty": 30}] * 2).status_code == 400
    assert send(client, pickupAsap=False, pickupTime="12:10").status_code == 400
    assert send(client, pickupAsap=False, pickupTime="12:30").status_code == 201


def test_sold_out_is_rejected(client):
    run(database.db.menu.update_one({"_id": "m1"}, {"$set": {"available": False}}))
    assert send(client).status_code == 400


def test_qris_needs_a_real_image(client):
    assert send(client, payment="qris").status_code == 400
    assert send(client, payment="qris", proof=b"not an image").status_code == 400
    assert send(client, payment="qris", proof=PNG + b"0" * 5_300_000).status_code == 413
    assert used() == 0
    o = send(client, payment="qris", proof=PNG).json()
    assert o["payStatus"] == "verifikasi" and o["hasProof"] and "proof" not in o


def test_package_price_quota_and_reservation(client):
    o = send(client, **package(qty=8, reserve=True, price=1)).json()
    assert o["total"] == 8 * 125000 and o["discount"] == 0
    res = run(database.db.reservations.find_one({"orderId": o["id"]}))
    assert res["code"].startswith("RSV-") and res["fromPaket"]
    r = send(client, **package(qty=3))
    assert r.status_code == 400 and "tersisa 2" in r.json()["detail"]
    assert send(client, **package(qty=2)).status_code == 201


def test_delivery_waits_for_fee_then_allows_cancel(client):
    o = send(client, type="paket-hantaran", payment="qris", items=[], pkg={
        "date": TOMORROW, "time": "12:00", "ekor": 2, "ayam": 1, "bebek": 1,
        "courier": "Go Send", "address": "Jl. Mawar 1"}).json()
    assert o["status"] == "konfirmasi-ongkir" and o["total"] == 160000
    r = client.post(f"/api/orders/{o['id']}/proof", data={"token": o["token"]},
                    files={"proof": ("a.png", PNG, "image/png")})
    assert r.status_code == 400


def test_track_and_guess_limit(client):
    o = send(client).json()
    assert client.get(f"/api/orders/track/{o['token']}").json()["id"] == o["id"]
    good = {"number": f"WSR-{o['number']}", "phone": "7890"}
    assert client.post("/api/orders/track", json=good).status_code == 200
    for _ in range(10):
        assert client.post("/api/orders/track", json={**good, "phone": "0000"}).status_code == 404
    assert client.post("/api/orders/track", json=good).status_code == 429


def test_upload_proof_needs_the_token(client):
    o = send(client).json()
    run(database.db.orders.update_one({"_id": o["id"]}, {"$set": {"payment": "qris"}}))
    url, files = f"/api/orders/{o['id']}/proof", {"proof": ("a.png", PNG, "image/png")}
    assert client.post(url, data={"token": "wrong"}, files=files).status_code == 404
    assert client.post(url, data={"token": o["token"]}, files=files).json()["payStatus"] == "verifikasi"
    assert client.post(url, data={"token": o["token"]}, files=files).status_code == 400


def test_cancel_gives_everything_back_once(client):
    a = send(client).json()
    b = send(client, **package(qty=10, reserve=True)).json()
    for o in (a, b):
        url = f"/api/orders/{o['id']}/cancel-customer"
        assert client.post(url, json={"token": o["token"]}).json()["status"] == "dibatalkan"
        assert client.post(url, json={"token": o["token"]}).status_code == 400
    assert used() == 0
    assert run(database.db.reservations.find_one({}))["status"] == "dibatalkan"
    assert send(client, **package(qty=10)).status_code == 201


def test_paid_order_cannot_be_self_cancelled(client):
    o = send(client, payment="qris", proof=PNG).json()
    r = client.post(f"/api/orders/{o['id']}/cancel-customer", json={"token": o["token"]})
    assert r.status_code == 400
