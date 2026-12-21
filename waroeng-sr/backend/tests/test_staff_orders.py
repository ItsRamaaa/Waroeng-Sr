from test_orders import PNG, client, package, run, send, used  # noqa: F401
from app import db as database

from app.security import hash_password


def login(c, role):
    run(database.db.users.update_one({"username": role}, {"$set": {"password_hash": hash_password("test-pass-123")}}))
    assert c.post("/api/auth/login", json={"identifier": role, "password": "test-pass-123"}).status_code == 200


def act(c, o, action, **body):
    return c.post(f"/api/orders/{o['id']}/{action}", json=body or None)


def test_login_is_required(client):
    o = send(client).json()
    assert client.get("/api/orders").status_code == 401
    assert act(client, o, "forward").status_code == 401


def test_forward_then_complete_only_in_order(client):
    o = send(client).json()
    login(client, "kasir")
    assert act(client, o, "complete").status_code == 400
    assert act(client, o, "forward").json()["status"] == "diproses"
    assert act(client, o, "forward").status_code == 400
    done = act(client, o, "complete").json()
    assert done["status"] == "selesai" and done["logs"][-1]["by"] == "Kasir"
    login(client, "admin")
    assert act(client, o, "cancel", reason="x").status_code == 400


def test_qris_must_be_verified_before_kitchen(client):
    o = send(client, payment="qris", proof=PNG).json()
    login(client, "admin")
    assert act(client, o, "forward").status_code == 400
    assert client.get(f"/api/orders/{o['id']}/proof").content == PNG
    assert act(client, o, "reject", reason="  ").status_code == 400
    assert act(client, o, "reject", reason="buram").json()["payStatus"] == "ditolak"
    assert act(client, o, "verify").status_code == 400
    client.post(f"/api/orders/{o['id']}/proof", data={"token": o["token"]},
                files={"proof": ("b.png", PNG, "image/png")})
    assert act(client, o, "verify").json()["payStatus"] == "lunas"
    assert act(client, o, "forward").status_code == 200


def test_setting_allows_unpaid_qris(client):
    o = send(client, payment="qris", proof=PNG).json()
    run(database.db.settings.update_one({"_id": "main"}, {"$set": {"requirePaidQris": False}}))
    login(client, "admin")
    assert act(client, o, "forward").status_code == 200


def test_admin_cancel_needs_reason_and_gives_back(client):
    o = send(client, **package(qty=10, reserve=True)).json()
    login(client, "kasir")
    assert act(client, o, "cancel", reason="x").status_code == 403
    login(client, "admin")
    assert act(client, o, "cancel", reason=" ").status_code == 400
    assert act(client, o, "cancel", reason="habis").json()["status"] == "dibatalkan"
    assert act(client, o, "cancel", reason="habis").status_code == 400
    assert run(database.db.reservations.find_one({}))["status"] == "ditolak"
    assert send(client, **package(qty=10)).status_code == 201


def test_shipping_fee_then_paid(client):
    o = send(client, type="paket-hantaran", payment="qris", items=[], pkg={
        **package()["pkg"], "ekor": 1, "ayam": 1, "courier": "Shopee", "address": "Jl. Mawar 1"}).json()
    login(client, "admin")
    assert act(client, o, "paid").status_code == 400
    assert act(client, o, "shipping", fee=-1).status_code == 422
    r = act(client, o, "shipping", fee=15000).json()
    assert r["total"] == 100000 and r["status"] == "menunggu"
    assert act(client, o, "paid").json()["payStatus"] == "lunas"
    assert act(client, o, "pickup", time="14:00").json()["pickupConfirmed"] == "14:00"


def test_cashier_order(client):
    body = {"type": "makan-tempat", "payment": "tunai", "items": [{"menuId": "m1", "qty": 2}], "cashReceived": 70000}
    login(client, "admin")
    assert client.post("/api/orders/kasir", json=body).status_code == 403
    login(client, "kasir")
    assert client.post("/api/orders/kasir", json=body).status_code == 400
    assert used() == 0
    r = client.post("/api/orders/kasir", json={**body, "cashReceived": 100000})
    assert r.status_code == 201
    o = r.json()
    assert (o["change"], o["status"], o["payStatus"], o["name"]) == (25000, "diproses", "lunas", "Tamu Kasir")
    assert used() == 1


def test_kitchen_sees_limited_list_and_no_money_actions(client):
    send(client)
    o = send(client).json()
    login(client, "kasir")
    act(client, o, "forward")
    login(client, "dapur")
    rows = client.get("/api/orders").json()
    assert [r["id"] for r in rows] == [o["id"]] and "phone" not in rows[0]
    assert act(client, o, "paid").status_code == 403
    assert act(client, o, "complete").status_code == 200
