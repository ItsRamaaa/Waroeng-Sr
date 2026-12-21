import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Search } from 'lucide-react';
import CustomerLayout from '@/components/CustomerLayout';
import { useStore, rp, orderNo, readImage, TYPE_LABEL, PAY_LABEL, METHOD_LABEL, RES_STATUS_LABEL, type Reservation } from '@/lib/store';
import { waLink, waTanyaPesanan, waBatalPesanan, waTanyaReservasi } from '@/lib/wa';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api';
import {
  trackByToken, trackByNumber, uploadProofFile, cancelOrderByCustomer, lookupReservationApi, cancelReservationApi,
  dataUrlToFile, errorMessage, type TrackedOrder,
} from '@/lib/customerApi';

// Alur cek status: pesanan (nomor + 4 digit WA / tautan token) dan reservasi (kode + 4 digit WA)
const STAGES = ['Menunggu', 'Diproses', 'Selesai (siap diambil)'];

function ReservationCard({ r, phone, onChange }: { r: Reservation; phone: string; onChange: (r: Reservation) => void }) {
  const { settings } = useStore();
  const color = r.status === 'dikonfirmasi' ? 'bg-[#2E7D32] text-white' : r.status === 'menunggu' ? 'bg-[#D48806] text-white' : 'bg-[#D32F2F] text-white';
  const cancel = async () => {
    if (!window.confirm(`Batalkan reservasi ${r.code}?`)) return;
    try {
      onChange(await cancelReservationApi(r.code, phone));
      toast.success('Reservasi dibatalkan');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <div className="card-b space-y-4" data-testid="reservasi-detail">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <p className="font-heading font-bold text-2xl text-[#14452F]" data-testid="reservasi-kode">{r.code}</p>
          <p className="text-xs text-[#4B6B5B]">{r.name}{r.fromPaket ? ' · bagian dari pesanan paket' : ''}</p>
        </div>
        <span className={`text-xs font-bold px-3 py-1 rounded-full ${color}`} data-testid="reservasi-status">{RES_STATUS_LABEL[r.status]}</span>
      </div>
      <div className="bg-[#F2FBF5] rounded-2xl p-5 space-y-2 text-sm">
        <div className="flex justify-between"><span className="text-[#4B6B5B]">Tanggal</span><span className="font-bold">{r.date}</span></div>
        <div className="flex justify-between"><span className="text-[#4B6B5B]">Jam</span><span className="font-bold">{r.time} WIB</span></div>
        <div className="flex justify-between"><span className="text-[#4B6B5B]">Jumlah tamu</span><span className="font-bold">{r.people} orang</span></div>
        {r.note && <div className="flex justify-between gap-3"><span className="text-[#4B6B5B]">Catatan</span><span>{r.note}</span></div>}
      </div>
      {r.status === 'menunggu' && <p className="warn-box">Admin akan mengonfirmasi lewat WhatsApp. Cek halaman ini secara berkala.</p>}
      {r.status === 'dikonfirmasi' && <p className="info-box">Meja ditahan sampai {settings.holdMinutes} menit dari jam reservasi.</p>}
      {r.status === 'ditolak' && <p className="bg-[#FDECEC] text-[#B62525] text-sm rounded-xl p-3">Reservasi ditolak{r.rejectReason ? `: ${r.rejectReason}` : ''}. Silakan ajukan jadwal lain.</p>}
      <div className="flex flex-wrap gap-2">
        <a href={waLink(settings.wa, waTanyaReservasi(r))} target="_blank" rel="noreferrer" className="btn-green flex-1">Tanya Lewat WhatsApp</a>
        {(r.status === 'menunggu' || r.status === 'dikonfirmasi') && !r.fromPaket && (
          <button onClick={() => { void cancel(); }} className="btn-ghost !text-[#D32F2F]" data-testid="btn-batal-reservasi">Batalkan Reservasi</button>
        )}
      </div>
    </div>
  );
}

export default function StatusPage() {
  const { settings } = useStore();
  const { token } = useParams();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'pesanan' | 'reservasi'>(sp.has('reservasi') ? 'reservasi' : 'pesanan');
  const [no, setNo] = useState(sp.get('reservasi') ?? '');
  const [phone, setPhone] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [resv, setResv] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false);

  // Muat pesanan dari tautan token, lalu segarkan tiap 30 detik agar status dari kasir/dapur terlihat.
  useEffect(() => {
    if (!token || tab !== 'pesanan') { setOrder(null); return; }
    let alive = true;
    const load = (first: boolean) => trackByToken(token)
      .then((o) => { if (alive) { setOrder(o); setNotFound(false); } })
      .catch(() => { if (alive && first) { setOrder(null); setNotFound(true); } });
    void load(true);
    const id = setInterval(() => { void load(false); }, 30000);
    return () => { alive = false; clearInterval(id); };
  }, [token, tab]);

  const switchTab = (t: 'pesanan' | 'reservasi') => { setTab(t); setNo(''); setNotFound(false); setResv(null); setOrder(null); if (token) navigate('/status'); };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotFound(false);
    try {
      if (tab === 'reservasi') {
        setResv(await lookupReservationApi(no, phone));
      } else {
        const o = await trackByNumber(no, phone);
        setOrder(o);
        navigate(`/status/${o.token}`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else toast.error(errorMessage(err));
      if (tab === 'reservasi') setResv(null);
      else { setOrder(null); navigate('/status'); }
    } finally {
      setBusy(false);
    }
  };

  const onProof = async (f: File | null) => {
    if (!f || !order) return;
    try {
      const file = await dataUrlToFile(await readImage(f));
      setOrder(await uploadProofFile(order.id, order.token, file));
      toast.success('Bukti bayar terkirim, menunggu verifikasi.');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const cancel = async () => {
    if (!order) return;
    const reason = window.prompt('Alasan pembatalan (opsional):');
    if (reason === null) return;
    try {
      setOrder(await cancelOrderByCustomer(order.id, order.token, reason));
      toast.success('Pesanan dibatalkan');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const idx = order ? (order.status === 'selesai' ? 2 : order.status === 'diproses' ? 1 : 0) : -1;
  const canUpload = !!order && order.payment === 'qris' && (order.payStatus === 'belum' || order.payStatus === 'ditolak')
    && order.status !== 'konfirmasi-ongkir' && order.status !== 'dibatalkan';
  const open = !!order && (order.status === 'menunggu' || order.status === 'konfirmasi-ongkir');
  const selfCancel = open && order.payStatus !== 'lunas' && order.payStatus !== 'verifikasi';

  return (
    <CustomerLayout>
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-6 w-full">
        <div className="text-center space-y-1">
          <p className="overline-b">Lacak</p>
          <h1 className="h-serif text-4xl">Cek Status</h1>
        </div>
        <div className="flex justify-center gap-2">
          <button onClick={() => switchTab('pesanan')} className={`pill ${tab === 'pesanan' ? 'pill-on' : 'pill-off'}`} data-testid="tab-status-pesanan">Pesanan</button>
          <button onClick={() => switchTab('reservasi')} className={`pill ${tab === 'reservasi' ? 'pill-on' : 'pill-off'}`} data-testid="tab-status-reservasi">Reservasi Meja</button>
        </div>

        <form onSubmit={(e) => { void search(e); }} className="card-b grid sm:grid-cols-[1fr_1fr_auto] gap-3" data-testid="form-cek-status">
          <input value={no} onChange={(e) => setNo(e.target.value)} placeholder={tab === 'pesanan' ? 'Nomor pesanan, contoh: 4821' : 'Kode reservasi, contoh: RSV-3157'} data-testid="input-nomor-pesanan" className="input-b" required />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="4 digit terakhir WhatsApp" inputMode="numeric" maxLength={15} data-testid="input-wa-status" className="input-b" required />
          <button className="btn-dark disabled:opacity-50" disabled={busy} data-testid="btn-cek-status"><Search className="w-4 h-4" /> Cek</button>
        </form>

        {notFound && (
          <div className="card-b text-center text-sm text-[#4B6B5B]" data-testid="status-not-found">
            {tab === 'pesanan' ? 'Pesanan' : 'Reservasi'} tidak ditemukan. Periksa nomor dan 4 digit terakhir WhatsApp Anda.
          </div>
        )}

        {tab === 'reservasi' && resv && <ReservationCard r={resv} phone={phone} onChange={setResv} />}

        {order && (
          <div className="card-b space-y-6" data-testid="status-detail">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <p className="font-heading font-bold text-2xl text-[#14452F]" data-testid="status-number">#{orderNo(order)}</p>
                <p className="text-xs text-[#4B6B5B]">{order.name} · {TYPE_LABEL[order.type]}</p>
              </div>
              <span className="badge-red" data-testid="status-bayar">{PAY_LABEL[order.payStatus]}</span>
            </div>

            {order.status === 'dibatalkan' && <p className="bg-[#FDECEC] text-[#B62525] text-sm rounded-xl p-3" data-testid="status-batal">Pesanan dibatalkan. {order.cancelReason}</p>}
            {order.status === 'konfirmasi-ongkir' && <p className="warn-box" data-testid="status-ongkir">Admin sedang menghitung ongkir. Setelah total dikonfirmasi, bayar QRIS dan unggah bukti di halaman ini.</p>}

            {order.status !== 'dibatalkan' && (
              <div className="flex items-center justify-between" data-testid="status-stepper">
                {STAGES.map((s, i) => (
                  <div key={s} className="flex-1 flex items-center last:flex-none">
                    <div className="flex flex-col items-center gap-1.5">
                      <span className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold ${i <= idx ? 'bg-[#2E7D32] text-white' : 'bg-[#E0EBE4] text-[#8AA396]'}`}>
                        {i <= idx ? <Check className="w-4 h-4" /> : i + 1}
                      </span>
                      <span className={`text-[10px] font-bold text-center ${i <= idx ? 'text-[#14452F]' : 'text-[#8AA396]'}`}>{s}</span>
                    </div>
                    {i < STAGES.length - 1 && <span className={`flex-1 h-0.5 mx-1 ${i < idx ? 'bg-[#2E7D32]' : 'bg-[#E0EBE4]'}`} />}
                  </div>
                ))}
              </div>
            )}

            <div className="bg-[#F2FBF5] rounded-2xl p-5 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-[#4B6B5B]">Jam usulan</span><span className="font-bold">{order.pickupTime}</span></div>
              <div className="flex justify-between"><span className="text-[#4B6B5B]">Jam dikonfirmasi admin</span><span className="font-bold" data-testid="status-jam-konfirmasi">{order.pickupConfirmed ?? 'Menunggu konfirmasi'}</span></div>
              {order.date && <div className="flex justify-between"><span className="text-[#4B6B5B]">Tanggal</span><span className="font-bold">{order.date}</span></div>}
              {order.courier && <div className="flex justify-between"><span className="text-[#4B6B5B]">Kurir</span><span className="font-bold">{order.courier}</span></div>}
              {order.items.map((it) => (
                <div key={it.menuId} className="flex justify-between gap-3"><span>{it.name} ×{it.qty}</span><span>{rp(it.price * it.qty)}</span></div>
              ))}
              {order.discount > 0 && <div className="flex justify-between text-[#D32F2F]"><span>Promo</span><span>-{rp(order.discount)}</span></div>}
              {order.courier && <div className="flex justify-between"><span>Ongkir</span><span>{order.shippingFee === null ? 'Dikonfirmasi admin' : rp(order.shippingFee)}</span></div>}
              <div className="flex justify-between border-t border-[#CDE8D8] pt-2 font-bold"><span>Total</span><span data-testid="status-total">{rp(order.total)}</span></div>
              <div className="flex justify-between"><span className="text-[#4B6B5B]">Metode bayar</span><span className="font-bold">{METHOD_LABEL[order.payment]}</span></div>
            </div>

            {order.hasProof && <p className="info-box" data-testid="status-bukti">Bukti bayar sudah terkirim.</p>}
            {order.payStatus === 'ditolak' && <p className="bg-[#FDECEC] text-[#B62525] text-sm rounded-xl p-3">Bukti bayar ditolak: {order.rejectReason}. Silakan unggah ulang.</p>}
            {canUpload && (
              <div className="border border-[#CDE8D8] rounded-2xl p-4 flex flex-col sm:flex-row gap-4" data-testid="status-upload">
                <img src={settings.qris} alt="QRIS" className="w-32 rounded-xl border border-[#E0EBE4]" />
                <div className="space-y-2 text-sm">
                  <p>Bayar <b>{rp(order.total)}</b> lewat QRIS, lalu unggah screenshot bukti bayar.</p>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { void onProof(e.target.files?.[0] ?? null); }} data-testid="input-bukti-status" className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:font-bold file:bg-[#14452F] file:text-white" />
                </div>
              </div>
            )}
            <p className="info-box">Tunjukkan nomor pesanan ke kasir saat mengambil pesanan.</p>
            <div className="flex flex-wrap gap-2">
              <a href={waLink(settings.wa, waTanyaPesanan(order))} target="_blank" rel="noreferrer" className="btn-green flex-1" data-testid="btn-wa-tanya">Tanya Lewat WhatsApp</a>
              {selfCancel && <button onClick={() => { void cancel(); }} className="btn-ghost !text-[#D32F2F]" data-testid="btn-batal-pesanan">Batalkan Pesanan</button>}
              {open && !selfCancel && <a href={waLink(settings.wa, waBatalPesanan(order))} target="_blank" rel="noreferrer" className="btn-ghost !text-[#D32F2F]" data-testid="btn-batal-wa">Ajukan Pembatalan (WA)</a>}
            </div>
            {open && <p className="text-[11px] text-[#4B6B5B]">Pembatalan hanya bisa sebelum pesanan diproses dapur. Pesanan yang sudah dibayar dibatalkan lewat WhatsApp untuk pengembalian dana.</p>}
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
