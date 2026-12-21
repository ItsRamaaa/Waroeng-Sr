import asyncio

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import seed
from app import db as database
from app.auth import require_perm
from app.config import settings
from app.main import app

PW = {"owner": "ownerpass123", "admin": "adminpass123", "kasir": "kasirpass123", "dapur": "dapurpass123"}


@pytest.fixture()
def client(monkeypatch):
    mock = AsyncMongoMockClient()["test"]
    for role, pw in PW.items():
        monkeypatch.setattr(settings, f"seed_{role}_password", pw)
    asyncio.run(seed.seed(mock))
    monkeypatch.setattr(database, "db", mock)
    return TestClient(app)


def login(c, ident, pw, **extra):
    return c.post("/api/auth/login", json={"identifier": ident, "password": pw, **extra})


def test_web_login_sets_cookie_without_token(client):
    r = login(client, "owner", PW["owner"])
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "owner" and "token" not in r.json()
    assert "httponly" in r.headers["set-cookie"].lower()


def test_login_by_email_case_insensitive(client):
    assert login(client, " Admin@Waroengsr.id ", PW["admin"]).status_code == 200


def test_wrong_password_and_unknown_user(client):
    assert login(client, "owner", "nope").status_code == 401
    assert login(client, "ghost", "nope").status_code == 401


def test_inactive_user_cannot_login(client):
    asyncio.run(database.db.users.update_one({"username": "kasir"}, {"$set": {"active": False}}))
    assert login(client, "kasir", PW["kasir"]).status_code == 401


def test_me_with_cookie_bearer_and_without(client):
    assert client.get("/api/auth/me").status_code == 401
    token = login(client, "admin", PW["admin"], client="mobile").json()["token"]
    assert client.get("/api/auth/me").json()["user"]["username"] == "admin"  # cookie
    fresh = TestClient(app)
    assert fresh.get("/api/auth/me").status_code == 401
    r = fresh.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200 and r.json()["user"]["role"] == "admin"


def test_deactivated_user_loses_access_immediately(client):
    login(client, "dapur", PW["dapur"])
    assert client.get("/api/auth/me").status_code == 200
    asyncio.run(database.db.users.update_one({"username": "dapur"}, {"$set": {"active": False}}))
    assert client.get("/api/auth/me").status_code == 401


def test_logout_clears_session(client):
    login(client, "owner", PW["owner"])
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_lockout_after_5_wrong_tries(client):
    for _ in range(5):
        assert login(client, "owner", "wrong").status_code == 401
    assert login(client, "owner", PW["owner"]).status_code == 429  # even the right password is blocked
    assert login(client, "admin", PW["admin"]).status_code == 200  # other accounts are unaffected


def test_permissions(client):
    @app.get("/api/_t/laporan")
    async def _laporan(u=Depends(require_perm("laporan"))):
        return {"ok": True}

    assert client.get("/api/_t/laporan").status_code == 401
    login(client, "admin", PW["admin"])
    assert client.get("/api/_t/laporan").status_code == 403
    login(client, "owner", PW["owner"])
    assert client.get("/api/_t/laporan").status_code == 200
