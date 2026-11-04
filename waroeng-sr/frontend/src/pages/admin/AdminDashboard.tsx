import { Link } from 'react-router-dom';
import { ShoppingBag, Wallet, ShieldAlert, CalendarCheck, PackageOpen } from 'lucide-react';
import { useStore, rp, wibToday, wibDateOf, TYPE_LABEL, STATUS_LABEL, PAY_LABEL } from '@/lib/store';

export default function AdminDashboard() {
  const { orders, reservations, stock, can, session } = useStore();
  const owner = session?.role === 'owner';
  // Definisi dashboard: pesanan hari ini (WIB, tidak dibatalkan) dan pendapatan lunas tanpa ongkir
  const todayOrders = orders.filter((o) => o.status !== 'dibatalkan' && wibDateOf(o.createdAt) === wibToday());
  const revenue = todayOrders.filter((o) => o.payStatus === 'lunas').reduce((a, o) => a + o.total - (o.shippingFee ?? 0), 0);
  const monthOrders = orders.filter((o) => o.status !== 'dibatalkan' && wibDateOf(o.createdAt).slice(0, 7) === wibToday().slice(0, 7));
  const monthRevenue = monthOrders.filter((o) => o.payStatus === 'lunas').reduce((a, o) => a + o.total - (o.shippingFee ?? 0), 0);
  const avg = monthOrders.length ? monthRevenue / Math.max(1, monthOrders.filter((o) => o.payStatus === 'lunas').length) : 0;
  const needVerify = orders.filter((o) => o.payStatus === 'verifikasi').length;
  const waitingRes = reservations.filter((r) => r.status === 'menunggu').length;
  const lowStock = stock.filter((s) => s.stock <= s.min);

  const cards = owner ? [
    { label: 'Pesanan Hari Ini', value: String(todayOrders.length), icon: ShoppingBag, color: 'bg-[#14452F]' },
    { label: 'Pendapatan Hari Ini', value: rp(revenue), icon: Wallet, color: 'bg-[#2E7D32]' },
    { label: 'Pesanan Bulan Ini', value: String(monthOrders.length), icon: CalendarCheck, color: 'bg-[#0F3524]' },
    { label: 'Pendapatan Bulan Ini', value: rp(monthRevenue), icon: Wallet, color: 'bg-[#D48806]' },
    { label: 'Rata-rata per Transaksi', value: rp(avg), icon: PackageOpen, color: 'bg-[#D32F2F]' },
  ] : [
    { label: 'Pesanan Hari Ini', value: String(todayOrders.length), icon: ShoppingBag, color: 'bg-[#14452F]' },
    { label: 'Pendapatan Hari Ini', value: rp(revenue), icon: Wallet, color: 'bg-[#2E7D32]' },
    { label: 'Perlu Verifikasi Bayar', value: String(needVerify), icon: ShieldAlert, color: 'bg-[#D48806]' },
    { label: 'Reservasi Menunggu', value: String(waitingRes), icon: CalendarCheck, color: 'bg-[#0F3524]' },
    { label: 'Stok Hampir Habis', value: String(lowStock.length), icon: PackageOpen, color: 'bg-[#D32F2F]' },
  ];

  return (
    <div className="space-y-8">
      <div>
        <p className="overline-b">{owner ? 'Ringkasan Usaha (Pemilik)' : 'Ringkasan Operasional Hari Ini'}</p>
        <h1 className="h-serif text-3xl mt-1">Dashboard</h1>
        {owner && <Link to="/admin/laporan" className="btn-ghost btn-sm mt-3" data-testid="dash-ke-laporan">Lihat Laporan & Histori Penjualan →</Link>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="card-b !p-5 space-y-2" data-testid={`stat-${c.label.replace(/\s|\(/g, '-').replace(/\)/g, '').toLowerCase()}`}>
            <span className={`w-9 h-9 rounded-xl ${c.color} text-white flex items-center justify-center`}><c.icon className="w-4.5 h-4.5" /></span>
            <p className="font-heading font-bold text-2xl text-[#14452F]">{c.value}</p>
            <p className="text-xs text-[#4B6B5B]">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 card-b !p-0 overflow-hidden">
          <p className="font-bold text-[#14452F] px-6 py-4 border-b border-[#E0EBE4]">Pesanan Terbaru</p>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#F2FBF5]"><tr><th className="th-b">Nomor</th><th className="th-b">Pemesan</th><th className="th-b">Tipe</th><th className="th-b">Bayar</th><th className="th-b">Status</th></tr></thead>
              <tbody>
                {orders.slice(0, 8).map((o) => (
                  <tr key={o.id} className="border-t border-[#E0EBE4]" data-testid={`dash-order-${o.number}`}>
                    <td className="td-b font-bold">#{`WSR-${o.number}`}</td>
                    <td className="td-b">{o.name}</td>
                    <td className="td-b">{TYPE_LABEL[o.type]}</td>
                    <td className="td-b">{PAY_LABEL[o.payStatus]}</td>
                    <td className="td-b">{STATUS_LABEL[o.status]}</td>
                  </tr>
                ))}
                {orders.length === 0 && <tr><td className="td-b text-[#4B6B5B]" colSpan={5}>Belum ada pesanan.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card-b space-y-3">
          <p className="font-bold text-[#14452F]">Reservasi Menunggu</p>
          {reservations.filter((r) => r.status === 'menunggu').slice(0, 6).map((r) => (
            <div key={r.id} className="border border-[#E0EBE4] rounded-xl p-3 text-sm">
              <p className="font-bold text-[#14452F]">{r.name}</p>
              <p className="text-xs text-[#4B6B5B]">{r.date} · {r.time} · {r.people} orang{r.fromPaket ? ' · Dari pesanan paket' : ''}</p>
            </div>
          ))}
          {reservations.filter((r) => r.status === 'menunggu').length === 0 && <p className="text-xs text-[#4B6B5B]">Tidak ada reservasi menunggu.</p>}
          {can('reservasi') && <Link to="/admin/reservasi" className="btn-ghost btn-sm">Kelola Reservasi</Link>}
        </div>
      </div>
    </div>
  );
}
