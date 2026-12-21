import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import CustomerLayout from '@/components/CustomerLayout';
import { waLink as wa, waUmum, waTanyaPesanan } from '@/lib/wa';
import { useStore, rp, TYPE_LABEL } from '@/lib/store';
import { trackByToken, type TrackedOrder } from '@/lib/customerApi';

export default function OrderSuccess() {
  const { settings } = useStore();
  const navigate = useNavigate();
  const { token = '' } = useParams();
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  useEffect(() => {
    let alive = true;
    trackByToken(token).then((o) => { if (alive) setOrder(o); }).catch(() => { /* tetap tampilkan WSR-???? */ });
    return () => { alive = false; };
  }, [token]);
  const waLink = order ? wa(settings.wa, waTanyaPesanan(order)) : wa(settings.wa, waUmum());

  return (
    <CustomerLayout>
      <div className="max-w-2xl mx-auto px-4 py-14 w-full">
        <div className="card-b text-center space-y-5" data-testid="order-success-card">
          <CheckCircle2 className="w-16 h-16 text-[#2E7D32] mx-auto" />
          <h1 className="h-serif text-3xl">Pesanan Anda Sudah Terkirim</h1>
          <p className="font-heading font-bold text-2xl text-[#D32F2F]" data-testid="order-success-number">#{order ? `WSR-${order.number}` : 'WSR-????'}</p>
          {order && (
            <div className="text-left bg-[#F2FBF5] rounded-2xl p-5 space-y-2 text-sm" data-testid="order-success-details">
              <div className="flex justify-between"><span className="text-[#4B6B5B]">Tipe</span><span className="font-bold">{TYPE_LABEL[order.type]}</span></div>
              <div className="flex justify-between"><span className="text-[#4B6B5B]">Pemesan</span><span className="font-bold">{order.name}</span></div>
              <div className="flex justify-between"><span className="text-[#4B6B5B]">Jam ambil / tiba (usulan)</span><span className="font-bold">{order.pickupTime}</span></div>
              {order.items.map((it) => (
                <div key={it.menuId} className="flex justify-between"><span>{it.name} ×{it.qty}</span><span>{rp(it.price * it.qty)}</span></div>
              ))}
              {order.discount > 0 && <div className="flex justify-between text-[#D32F2F]"><span>Promo</span><span>-{rp(order.discount)}</span></div>}
              <div className="flex justify-between border-t border-[#CDE8D8] pt-2 font-bold text-base"><span>Total</span><span>{rp(order.total)}</span></div>
              <div className="flex justify-between"><span className="text-[#4B6B5B]">Metode bayar</span><span className="font-bold">{order.payment === 'qris' ? 'QRIS' : order.payment === 'tunai' ? 'Tunai' : 'Kasir'}</span></div>
              {order.type === 'paket-hantaran' && order.courier && (
                <p className="warn-box">Pengiriman lewat {order.courier}. Ongkir akan dikonfirmasi admin lewat WhatsApp sebelum pembayaran.</p>
              )}
            </div>
          )}
          <p className="info-box text-left">Tunjukkan nomor pesanan ini (dan bukti bayar QRIS bila ada) ke kasir saat mengambil pesanan.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button className="btn-green" data-testid="btn-success-status" onClick={() => navigate(order ? `/status/${order.token}` : '/status')}>Cek Status Pesanan</button>
            <a href={waLink} className="btn-ghost">Hubungi Lewat WhatsApp</a>
            <Link to="/menu" className="btn-ghost">Kembali ke Menu</Link>
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
}
