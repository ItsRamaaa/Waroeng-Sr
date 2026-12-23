from datetime import datetime
from io import BytesIO

import pytest
from openpyxl import load_workbook

from app import db as database
from app import reports
from app.timeutil import WIB
from test_orders import client, run  # noqa: F401
from test_staff_orders import login

NOW = datetime(2026, 12, 23, 12, 0, tzinfo=WIB)  # a Wednesday


def order(n, created, total, pay="lunas", status="selesai", shipping=None, name="Budi"):
    return {"_id": f"o{n}", "number": n, "token": f"t{n}", "source": "website", "type": "bawa-pulang",
            "name": name, "total": total, "shippingFee": shipping, "payStatus": pay, "status": status,
            "createdAt": created, "items": [{"menuId": "m1", "name": "Tengkleng", "qty": n}]}


@pytest.fixture(autouse=True)
def sales(client, monkeypatch):
    monkeypatch.setattr(reports, "wib_now", lambda: NOW)
    run(database.db.orders.insert_many([
        order(1, "2026-12-23T05:00:00+00:00", 50000, shipping=10000, name="=1+1"),
        order(2, "2026-12-22T18:00:00+00:00", 20000, pay="belum"),  # already the 23rd in WIB
        order(3, "2026-12-23T05:00:00+00:00", 99000, status="dibatalkan"),
        order(4, "2026-12-21T05:00:00+00:00", 30000),
        order(5, "2026-12-01T05:00:00+00:00", 5000),
    ]))


@pytest.mark.parametrize("period,count,revenue", [
    ("harian", 1, 40000), ("mingguan", 2, 70000), ("bulanan", 3, 75000)])
def test_totals(client, period, count, revenue):
    login(client, "owner")
    r = client.get(f"/api/reports?period={period}").json()
    assert (r["count"], r["revenue"]) == (count, revenue)


@pytest.mark.parametrize("role", ["admin", "kasir", "dapur"])
def test_only_owner(client, role):
    login(client, role)
    assert client.get("/api/reports").status_code == 403
    assert client.get("/api/reports/export.csv").status_code == 403


def test_csv(client):
    login(client, "owner")
    r = client.get("/api/reports/export.csv")
    text = r.content.decode("utf-8-sig")
    assert r.headers["content-type"].startswith("text/csv")
    assert "WSR-1;website;Bawa Pulang;'=1+1;50000" in text
    assert "WSR-3" not in text


def test_xlsx(client):
    login(client, "owner")
    r = client.get("/api/reports/export.xlsx")
    assert r.status_code == 200
    book = load_workbook(BytesIO(r.content))
    rows = {row[0].value: row for row in book["Daftar Pesanan"].iter_rows()}
    assert rows["WSR-1"][3].value == "=1+1" and rows["WSR-1"][3].data_type == "s"
    assert rows["WSR-1"][7].value == datetime(2026, 12, 23, 12, 0)  # shown in WIB
    assert "WSR-3" not in rows
    summary = {row[0].value: row[2].value for row in book["Ringkasan"].iter_rows()}
    assert summary["Pendapatan (lunas, tanpa ongkir)"] == 40000
