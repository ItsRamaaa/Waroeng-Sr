import pytest

from test_orders import client  # noqa: F401
from test_staff_orders import login

NEW = {"name": "Sari", "username": "sari", "email": "sari@example.com",
       "role": "kasir", "password": "rahasia-123"}


def can_login(c, password):
    r = c.post("/api/auth/login", json={"identifier": "sari", "password": password})
    return r.status_code == 200


def test_create_then_edit_keeps_password(client):
    login(client, "owner")
    made = client.post("/api/users", json=NEW)
    assert made.status_code == 201
    assert "password_hash" not in made.json() and "password" not in made.json()
    url = f"/api/users/{made.json()['id']}"
    assert client.put(url, json={**NEW, "name": "Sari W", "password": ""}).status_code == 200
    assert can_login(client, "rahasia-123")


@pytest.mark.parametrize("role", ["admin", "kasir", "dapur"])
def test_only_owner(client, role):
    login(client, role)
    assert client.get("/api/users").status_code == 403
    assert client.post("/api/users", json=NEW).status_code == 403


def test_bad_input(client):
    login(client, "owner")
    assert client.post("/api/users", json={**NEW, "password": "short"}).status_code == 400
    assert client.post("/api/users", json={**NEW, "username": "admin"}).status_code == 400
    assert client.post("/api/users", json={**NEW, "role": "boss"}).status_code == 422


def test_owner_cannot_lock_self_out(client):
    login(client, "owner")
    me = {"name": "Pemilik", "username": "owner", "email": "owner@waroengsr.id", "role": "owner"}
    assert client.delete("/api/users/u1").status_code == 400
    assert client.put("/api/users/u1", json={**me, "role": "admin"}).status_code == 400
    assert client.put("/api/users/u1", json={**me, "active": False}).status_code == 400


def test_deactivated_user_cannot_login(client):
    login(client, "owner")
    uid = client.post("/api/users", json=NEW).json()["id"]
    assert client.put(f"/api/users/{uid}", json={**NEW, "active": False}).status_code == 200
    assert not can_login(client, "rahasia-123")
    assert client.delete(f"/api/users/{uid}").status_code == 204
