import pytest

from test_orders import PNG, client  # noqa: F401
from test_staff_orders import login


def body(c, **over):
    return {**c.get("/api/settings").json(), **over}


def test_save_settings(client):
    login(client, "admin")
    r = client.put("/api/settings", json=body(client, paketQuota=5, openHour="08:30", qris="x"))
    assert r.status_code == 200
    assert (r.json()["paketQuota"], r.json()["openHour"]) == (5, "08.30")
    assert r.json()["qris"] == "/foto/qris/qris.jpeg"  # not changeable here


def test_existing_settings_without_instagram_get_safe_default(client):
    from app import db as database
    import asyncio

    asyncio.run(database.db.settings.update_one({"_id": "main"}, {"$unset": {"instagram": ""}}))
    r = client.get("/api/settings")
    assert r.status_code == 200
    assert r.json()["instagram"] == ""


def test_bad_settings(client):
    login(client, "admin")
    assert client.put("/api/settings", json=body(client, paketQuota=0)).status_code == 422
    assert client.put("/api/settings", json=body(client, openHour="21.00")).status_code == 400


@pytest.mark.parametrize("role", ["owner", "kasir", "dapur"])
def test_only_admin(client, role):
    login(client, role)
    assert client.put("/api/settings", json=body(client)).status_code == 403
    assert client.get("/api/recommendations/rules").status_code == 403


def test_qris_upload(client):
    login(client, "admin")
    r = client.post("/api/settings/qris", files={"file": ("q.png", PNG, "image/png")})
    assert r.status_code == 200
    assert client.get(r.json()["qris"]).content == PNG
    bad = client.post("/api/settings/qris", files={"file": ("q.png", b"hello", "image/png")})
    assert bad.status_code == 400


def test_save_rules(client):
    login(client, "admin")
    new = {**client.get("/api/recommendations/rules").json(), "count": 2}
    new["rules"]["pagi"] = ["m2", "m2", "nope", "m1"]
    r = client.put("/api/recommendations/rules", json=new)
    assert r.json()["rules"]["pagi"] == ["m2", "m1"]
    items = client.get("/api/recommendations?time=pagi").json()["items"]
    assert [m["id"] for m in items] == ["m2", "m1"]
