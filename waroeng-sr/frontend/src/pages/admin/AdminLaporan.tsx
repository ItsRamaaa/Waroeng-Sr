import { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { rp } from '@/lib/store';
import { apiGet } from '@/lib/api';
import { errorMessage } from '@/lib/customerApi';
import { toast } from 'sonner';

type Tab = 'harian' | 'mingguan' | 'bulanan';
interface Report {
  period: Tab; start: string; end: string; count: number; revenue: number;
  top: { name: string; qty: number }[]; chart: { label: string; total: number }[];
}

export default function AdminLaporan() {
  const [tab, setTab] = useState<Tab>('harian');
  const [data, setData] = useState<Report | null>(null);
  useEffect(() => {
    let alive = true;
    apiGet<Report>(`/reports?period=${tab}`)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) toast.error(errorMessage(e)); });
    return () => { alive = false; };
  }, [tab]);
  const report = data?.period === tab ? data : null;
  const top = report?.top ?? [];
  const chartData = report?.chart ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <p className="overline-b">Penjualan</p>
          <h1 className="h-serif text-3xl mt-1">Laporan</h1>
        </div>
        <div className="flex gap-2">
          <a className="btn-ghost" data-testid="btn-ekspor" href={`/api/reports/export.xlsx?period=${tab}`} download>Ekspor Excel</a>
          <a className="btn-ghost" data-testid="btn-ekspor-csv" href={`/api/reports/export.csv?period=${tab}`} download>Ekspor CSV</a>
        </div>
      </div>

      <div className="flex gap-2">
        {(['harian', 'mingguan', 'bulanan'] as Tab[]).map((t) => (
          <button key={t} data-testid={`tab-laporan-${t}`} onClick={() => setTab(t)} className={`pill ${tab === t ? 'pill-on' : 'pill-off'}`}>{t[0].toUpperCase() + t.slice(1)}</button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card-b !p-5">
          <p className="text-xs text-[#4B6B5B]">Jumlah Pesanan</p>
          <p className="font-heading font-bold text-3xl text-[#14452F]" data-testid="laporan-jumlah">{report ? report.count : '…'}</p>
        </div>
        <div className="card-b !p-5">
          <p className="text-xs text-[#4B6B5B]">Pendapatan (Lunas)</p>
          <p className="font-heading font-bold text-3xl text-[#2E7D32]" data-testid="laporan-pendapatan">{report ? rp(report.revenue) : '…'}</p>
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
      <p className="info-box">{report ? `Periode ${report.start} s/d ${report.end}.` : 'Memuat…'} Pesanan dibatalkan tidak dihitung; pendapatan = pesanan lunas tanpa ongkir. Laporan mencakup pesanan website dan pesanan manual kasir. Penjualan GoFood & GrabFood tidak tercatat.</p>
    </div>
  );
}
