"""Sales reports for the owner. Same rules as AdminLaporan.tsx."""
import csv
import io
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Response
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

from . import repo
from .auth import require_perm
from .timeutil import WIB, wib_now

router = APIRouter(prefix="/reports", tags=["reports"])
owner = Depends(require_perm("laporan"))

Period = Literal["harian", "mingguan", "bulanan"]
TYPE_LABEL = {
    "bawa-pulang": "Bawa Pulang", "makan-tempat": "Makan di Tempat",
    "paket-tempat": "Paket Makan di Tempat", "paket-hantaran": "Paket Hantaran",
}


def date_range(period: str) -> tuple[date, date]:
    today = wib_now().date()
    if period == "harian":
        return today, today
    if period == "mingguan":  # Monday to Sunday
        start = today - timedelta(days=today.weekday())
        return start, start + timedelta(days=6)
    start = today.replace(day=1)
    next_month = (start + timedelta(days=32)).replace(day=1)
    return start, next_month - timedelta(days=1)


def local(order: dict) -> datetime:
    return datetime.fromisoformat(order["createdAt"].replace("Z", "+00:00")).astimezone(WIB)


async def orders_in(start: date, end: date) -> list[dict]:
    # Reports consistently include only paid, completed orders.
    found = [
        o for o in await repo.orders_since("")
        if o.get("payStatus") == "lunas"
        and o.get("status") == "selesai"
        and start <= local(o).date() <= end
    ]
    return sorted(found, key=lambda o: o["createdAt"])


def summarise(period: str, orders: list[dict], start: date, end: date) -> dict:
    # Revenue: paid, completed orders only, without the shipping fee.
    revenue = sum(o["total"] - (o.get("shippingFee") or 0) for o in orders)

    sold: dict[str, dict] = {}
    for o in orders:
        for it in o["items"]:
            key = it["menuId"]
            name = f"{TYPE_LABEL[key]} (paket)" if key.startswith("paket-") else it["name"]
            sold.setdefault(key, {"name": name, "qty": 0})["qty"] += it["qty"]
    top = sorted(sold.values(), key=lambda x: -x["qty"])[:5]

    totals: dict[str, int] = {}
    if period == "harian":  # per hour, opening hours 09-20 widened if needed
        hours = [local(o).hour for o in orders]
        labels = [f"{h:02d}" for h in range(min([9, *hours]), max([20, *hours]) + 1)]
        for o in orders:
            key = f"{local(o).hour:02d}"
            totals[key] = totals.get(key, 0) + o["total"]
    else:  # per day
        days = [start + timedelta(days=i) for i in range((end - start).days + 1)]
        labels = [f"{d.day}/{d.month}" for d in days]
        for o in orders:
            d = local(o)
            key = f"{d.day}/{d.month}"
            totals[key] = totals.get(key, 0) + o["total"]

    return {
        "period": period, "start": start.isoformat(), "end": end.isoformat(),
        "count": len(orders), "revenue": revenue, "top": top,
        "chart": [{"label": label, "total": totals.get(label, 0)} for label in labels],
    }


@router.get("")
async def report(period: Period = "harian", _: dict = owner):
    start, end = date_range(period)
    return summarise(period, await orders_in(start, end), start, end)


def safe(value: str) -> str:
    # A customer name like "=1+1" must not run as a formula in Excel.
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@router.get("/export.csv")
async def export_csv(period: Period = "harian", _: dict = owner):
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";")
    writer.writerow(["Nomor", "Sumber", "Tipe", "Pemesan", "Total", "Pembayaran", "Status", "Waktu"])
    for o in await orders_in(*date_range(period)):
        writer.writerow([f"WSR-{o['number']}", o["source"], TYPE_LABEL[o["type"]], safe(o["name"]),
                         o["total"], o["payStatus"], o["status"], o["createdAt"]])
    return Response(
        buffer.getvalue().encode("utf-8-sig"),  # the BOM makes Excel read it as UTF-8
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="laporan-waroeng-sr-{period}.csv"'},
    )


GREEN, PALE = "14452F", "EEF5F0"
RUPIAH = '"Rp" #,##0'
LINE = Side(style="thin", color="C9D9CF")
BOX = Border(left=LINE, right=LINE, top=LINE, bottom=LINE)
PERIOD_LABEL = {"harian": "Harian", "mingguan": "Mingguan", "bulanan": "Bulanan"}
SOURCE_LABEL = {"website": "Website", "kasir": "Kasir"}
PAY_LABEL = {"belum": "Belum bayar", "verifikasi": "Menunggu verifikasi", "lunas": "Lunas",
             "ditolak": "Bukti ditolak"}
STATUS_LABEL = {"menunggu": "Menunggu", "konfirmasi-ongkir": "Konfirmasi Ongkir",
                "diproses": "Diproses", "selesai": "Selesai", "dibatalkan": "Dibatalkan"}


def title(sheet, text: str, subtitle: str, last: str) -> None:
    for row, value, size, height in ((1, text, 16, 30), (2, subtitle, 10, 18)):
        sheet.merge_cells(f"A{row}:{last}{row}")
        cell = sheet.cell(row, 1, value)
        cell.font = Font(bold=row == 1, size=size, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=GREEN)
        cell.alignment = Alignment(horizontal="center", vertical="center")
        sheet.row_dimensions[row].height = height


def table_row(sheet, row: int, values: list, header: bool = False) -> None:
    for column, value in enumerate(values, 1):
        cell = sheet.cell(row, column, value)
        cell.border = BOX
        if isinstance(value, str):
            cell.data_type = "s"  # text like "=1+1" must not run as a formula
        if header:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor=GREEN)
            cell.alignment = Alignment(horizontal="center")
        elif row % 2 == 0:
            cell.fill = PatternFill("solid", fgColor=PALE)


def a4(sheet, landscape: bool = False) -> None:
    sheet.page_setup.paperSize = sheet.PAPERSIZE_A4
    sheet.page_setup.orientation = "landscape" if landscape else "portrait"
    sheet.sheet_properties.pageSetUpPr.fitToPage = True
    sheet.page_setup.fitToWidth, sheet.page_setup.fitToHeight = 1, 0
    sheet.print_options.horizontalCentered = True
    sheet.oddFooter.center.text = "Halaman &P dari &N"


def build_workbook(period: str, orders: list[dict], start: date, end: date) -> Workbook:
    data = summarise(period, orders, start, end)
    paid = sum(1 for o in orders if o["payStatus"] == "lunas")
    subtitle = (f"Laporan Penjualan {PERIOD_LABEL[period]} | {start:%d/%m/%Y} s/d {end:%d/%m/%Y} | "
                f"Dibuat {wib_now():%d/%m/%Y %H:%M} WIB")
    book = Workbook()

    top = book.active
    top.title = "Ringkasan"
    title(top, "Waroeng SR & Tengkleng Djowo Mbah Sum", subtitle, "C")
    for letter, width in zip("ABC", (16, 46, 26)):
        top.column_dimensions[letter].width = width

    figures = [("Jumlah pesanan", data["count"], "0"),
               ("Pendapatan (lunas, tanpa ongkir)", data["revenue"], RUPIAH),
               ("Pesanan lunas", paid, "0"),
               ("Pesanan belum lunas", len(orders) - paid, "0")]
    for row, (label, value, fmt) in enumerate(figures, 4):
        top.merge_cells(f"A{row}:B{row}")
        table_row(top, row, [label])
        top.cell(row, 2).border = BOX
        cell = top.cell(row, 3, value)
        cell.number_format, cell.border, cell.font = fmt, BOX, Font(bold=True, size=13)

    table_row(top, 9, ["Peringkat", "Menu paling banyak dipesan", "Porsi"], header=True)
    for i, item in enumerate(data["top"], 1):
        table_row(top, 9 + i, [i, item["name"], item["qty"]])

    # chart (row 16) with its numbers in a table underneath (row 33)
    table_row(top, 33, ["Jam" if period == "harian" else "Tanggal", "Nilai termasuk ongkir dan belum lunas", "Nilai pesanan"], header=True)
    for i, point in enumerate(data["chart"], 34):
        table_row(top, i, [point["label"], None, point["total"]])
        top.cell(i, 3).number_format = RUPIAH
    last = 33 + len(data["chart"])
    chart = BarChart()
    chart.title = "Grafik Penjualan (per jam)" if period == "harian" else "Grafik Penjualan (per hari)"
    chart.add_data(Reference(top, min_col=3, min_row=33, max_row=last), titles_from_data=True)
    chart.set_categories(Reference(top, min_col=1, min_row=34, max_row=last))
    chart.legend = None
    chart.x_axis.delete = chart.y_axis.delete = False
    chart.y_axis.number_format = "#,##0"
    chart.series[0].graphicalProperties.solidFill = GREEN
    chart.width, chart.height = 16.5, 7.5
    top.add_chart(chart, "A16")
    a4(top)

    sheet = book.create_sheet("Daftar Pesanan")
    title(sheet, "Daftar Pesanan", subtitle, "H")
    table_row(sheet, 4, ["Nomor", "Sumber", "Tipe", "Pemesan", "Total", "Pembayaran", "Status", "Waktu (WIB)"],
              header=True)
    for row, o in enumerate(orders, 5):
        table_row(sheet, row, [
            f"WSR-{o['number']}", SOURCE_LABEL.get(o["source"], o["source"]), TYPE_LABEL[o["type"]], o["name"],
            o["total"], PAY_LABEL[o["payStatus"]], STATUS_LABEL[o["status"]], local(o).replace(tzinfo=None)])
        sheet.cell(row, 5).number_format = RUPIAH
        sheet.cell(row, 8).number_format = "dd/mm/yyyy hh:mm"
    for letter, width in zip("ABCDEFGH", (13, 11, 24, 24, 15, 20, 18, 18)):
        sheet.column_dimensions[letter].width = width
    sheet.freeze_panes = "A5"
    sheet.print_title_rows = "4:4"
    if orders:
        sheet.auto_filter.ref = f"A4:H{4 + len(orders)}"
    a4(sheet, landscape=True)
    return book


@router.get("/export.xlsx")
async def export_xlsx(period: Period = "harian", _: dict = owner):
    start, end = date_range(period)
    buffer = io.BytesIO()
    build_workbook(period, await orders_in(start, end), start, end).save(buffer)
    return Response(
        buffer.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="laporan-waroeng-sr-{period}.xlsx"'},
    )
