import { useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { useStore, rp, wibToday, wibDateOf, addDays, TYPE_LABEL, type OrderType } from '@/lib/store';

type Tab = 'harian' | 'mingguan' | 'bulanan';

export default function AdminLaporan() {
  const { orders } = useStore();
  const [tab, setTab] = useState<Tab>('harian');

  // Rentang laporan (WIB): harian, mingguan Senin–Minggu, bulanan kalender
  const range = useMemo(() => {
    const today = wibToday();
    if (tab === 'harian') return { start: today, end: today };
    if (tab === 'mingguan') {
      const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
      const start = addDays(today, -dow);
      return { start, end: addDays(start, 6) };
    }
    const start = today.slice(0, 8) + '01';
    const next = new Date(start + 'T00:00:00Z'); next.setUTCMonth(next.getUTCMonth() + 1);
    return { start, end: addDays(next.toISOString().slice(0, 10), -1) };
  }, [tab]);

  const filtered = useMemo(() => orders.filter((o) => {
    const d = wibDateOf(o.createdAt);
    return o.status !== 'dibatalkan' && d >= range.start && d <= range.end;
  }), [orders, range]);

  const revenue = filtered.filter((o) => o.payStatus === 'lunas').reduce((a, o) => a + o.total - (o.shippingFee ?? 0), 0);
  const top = useMemo(() => {
    const m: Record<string, { name: string; qty: number }> = {};
    for (const o of filtered) for (const it of o.items) {
      m[it.menuId] = m[it.menuId] || { name: it.menuId.startsWith('paket-') ? `${TYPE_LABEL[it.menuId as OrderType]} (paket)` : it.name, qty: 0 };
      m[it.menuId].qty += it.qty;
    }
    return Object.values(m).sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [filtered]);

  const chartData = useMemo(() => {
    if (tab === 'harian') {
      // Jam buka 09–20 WIB, diperluas bila ada pesanan di luar jam itu
      const wib = (o: { createdAt: string }) => (new Date(o.createdAt).getUTCHours() + 7) % 24;
      const seen = filtered.map(wib);
      const start = Math.min(9, ...seen);
      const end = Math.max(20, ...seen);
      return Array.from({ length: end - start + 1 }, (_, i) => start + i).map((h) => ({
        label: String(h).padStart(2, '0'),
        total: filtered.filter((o) => wib(o) === h).reduce((a, o) => a + o.total, 0),
      }));
    }
    const days: string[] = [];
    for (let d = range.start; d <= range.end; d = addDays(d, 1)) days.push(d);
    return days.map((key) => ({
      label: `${Number(key.slice(8))}/${Number(key.slice(5, 7))}`,
      total: filtered.filter((o) => wibDateOf(o.createdAt) === key).reduce((a, o) => a + o.total, 0),
    }));
  }, [filtered, tab, range]);

  const exportCsv = () => {
    const rows = [['Nomor', 'Sumber', 'Tipe', 'Pemesan', 'Total', 'Pembayaran', 'Status', 'Waktu']];
    for (const o of filtered) rows.push([`WSR-${o.number}`, o.source, TYPE_LABEL[o.type], o.name, String(o.total), o.payStatus, o.status, o.createdAt]);
    const blob = new Blob([rows.map((r) => r.join(';')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `laporan-waroeng-sr-${tab}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <p className="overline-b">Penjualan</p>
          <h1 className="h-serif text-3xl mt-1">Laporan</h1>
        </div>
        <button className="btn-ghost" data-testid="btn-ekspor" onClick={exportCsv}>Ekspor CSV</button>
      </div>

      <div className="flex gap-2">
        {(['harian', 'mingguan', 'bulanan'] as Tab[]).map((t) => (
          <button key={t} data-testid={`tab-laporan-${t}`} onClick={() => setTab(t)} className={`pill ${tab === t ? 'pill-on' : 'pill-off'}`}>{t[0].toUpperCase() + t.slice(1)}</button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card-b !p-5">
          <p className="text-xs text-[#4B6B5B]">Jumlah Pesanan</p>
          <p className="font-heading font-bold text-3xl text-[#14452F]" data-testid="laporan-jumlah">{filtered.length}</p>
        </div>
        <div className="card-b !p-5">
          <p className="text-xs text-[#4B6B5B]">Pendapatan (Lunas)</p>
          <p className="font-heading font-bold text-3xl text-[#2E7D32]" data-testid="laporan-pendapatan">{rp(revenue)}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="card-b" data-testid="grafik-penjualan">
          <p className="font-bold text-[#14452F] mb-4">Grafik Penjualan ({tab === 'harian' ? 'per jam' : 'per hari'})</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E0EBE4" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#4B6B5B' }} />
                <YAxis tick={{ fontSize: 10, fill: '#4B6B5B' }} tickFormatter={(v: number) => (v >= 1000 ? `${v / 1000}rb` : String(v))} width={40} />
                <Tooltip formatter={(value: number) => rp(value)} />
                <Bar dataKey="total" name="Penjualan" fill="#14452F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card-b">
          <p className="font-bold text-[#14452F] mb-4">Menu Paling Banyak Dipesan</p>
          <div className="space-y-2" data-testid="menu-teratas">
            {top.map((t, i) => (
              <div key={t.name} className="flex items-center gap-3 text-sm">
                <span className="w-6 h-6 rounded-full bg-[#14452F] text-white text-xs font-bold flex items-center justify-center">{i + 1}</span>
                <span className="flex-1 font-semibold text-[#142D21]">{t.name}</span>
                <span className="text-[#4B6B5B]">{t.qty} porsi</span>
              </div>
            ))}
            {top.length === 0 && <p className="text-xs text-[#4B6B5B]">Belum ada penjualan pada periode ini.</p>}
          </div>
        </div>
      </div>
      <p className="info-box">Periode {range.start} s/d {range.end}. Pesanan dibatalkan tidak dihitung; pendapatan = pesanan lunas tanpa ongkir. Laporan mencakup pesanan website dan pesanan manual kasir. Penjualan GoFood & GrabFood tidak tercatat.</p>
    </div>
  );
}
