import { useState } from 'react';
import { useStore, rp, orderNo, TYPE_LABEL, STATUS_LABEL, PAY_LABEL, METHOD_LABEL, type Order, type OrderStatus } from '@/lib/store';
import { waLink as wa, waKabariPesanan } from '@/lib/wa';
import { toast } from 'sonner';

// Alur kelola pesanan: pembayaran, ongkir, jam ambil, dapur, dan pembatalan
const FILTERS: { id: OrderStatus | 'semua'; label: string }[] = [
  { id: 'semua', label: 'Semua' }, { id: 'menunggu', label: 'Menunggu' }, { id: 'konfirmasi-ongkir', label: 'Konfirmasi Ongkir' },
  { id: 'diproses', label: 'Diproses' }, { id: 'selesai', label: 'Selesai' }, { id: 'dibatalkan', label: 'Dibatalkan' },
];
type Res = { ok: true } | { ok: false; error: string };

export default function AdminPesanan() {
  const s = useStore();
  const { orders, can } = s;
  const [filter, setFilter] = useState<OrderStatus | 'semua'>('semua');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Order | null>(null);
  const [fee, setFee] = useState('');
  const [busy, setBusy] = useState(false);
  const kelola = can('pesanan.kelola');

  const query = q.trim().toLowerCase();
  const list = orders
    .filter((o) => filter === 'semua' || o.status === filter)
    .filter((o) => !query || orderNo(o).toLowerCase().includes(query) || o.name.toLowerCase().includes(query));

  const run = async (action: () => Promise<Res>, msg: string) => {
    if (busy) return;
    setBusy(true);
    const r = await action();
    setBusy(false);
    if (r.ok) toast.success(msg); else toast.error(r.error);
  };
  const ask = (label: string, then: (text: string) => void) => {
    const text = window.prompt(label);
    if (text !== null) then(text.trim());
  };
  const bayar = can('bayar');
  const waLink = (o: Order) => wa(o.phone, waKabariPesanan(o));

  return (
    <div className="space-y-6">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #pesanan-receipt, #pesanan-receipt * { visibility: visible !important; }
          #pesanan-receipt { position: absolute !important; left: 0 !important; top: 0 !important; width: 80mm !important; }
          #pesanan-receipt .no-print { display: none !important; }
        }
      `}</style>
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4">
          <div className="card-b !p-0 w-full max-w-sm my-4">
            <div className="p-4 border-b border-[#E0EBE4] flex items-center justify-between no-print">
              <h2 className="font-bold text-[#14452F]">Pratinjau Struk</h2>
              <button className="btn-ghost btn-sm" onClick={() => setReceipt(null)}>Tutup</button>
            </div>
            <div id="pesanan-receipt" className="p-5 bg-white text-black text-xs">
              <div className="text-center mb-3">
                <p className="font-bold text-base">Waroeng SR &amp; Tengkleng Djowo Mbah Sum</p>
                <p>Jl. Raya Baturraden, Rempoah</p>
                <p>{new Date(receipt.createdAt).toLocaleString('id-ID')}</p>
                <p className="mt-2 font-bold">#{orderNo(receipt)}</p>
              </div>
              <div className="border-t border-dashed border-black pt-2 space-y-1">
                {receipt.items.map((it) => (
                  <div key={it.menuId} className="flex justify-between gap-2">
                    <span>{it.name} x{it.qty}</span>
                    <span>{rp(it.price * it.qty)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-black mt-2 pt-2 space-y-1">
                <div className="flex justify-between"><span>Subtotal</span><span>{rp(receipt.subtotal)}</span></div>
                {receipt.discount > 0 && <div className="flex justify-between"><span>Promo</span><span>-{rp(receipt.discount)}</span></div>}
                <div className="flex justify-between font-bold"><span>Total</span><span>{rp(receipt.total)}</span></div>
                <div className="flex justify-between">
                  <span>Pembayaran</span>
                  <span>{receipt.source === 'kasir' ? (receipt.payment === 'tunai' ? 'Tunai' : 'QRIS') : 'Bayar di kasir'}</span>
                </div>
                {receipt.source === 'kasir' && receipt.payment === 'tunai' && (
                  <>
                    <div className="flex justify-between"><span>Uang diterima</span><span>{rp(receipt.cashReceived ?? 0)}</span></div>
                    <div className="flex justify-between"><span>Kembalian</span><span>{rp(receipt.change ?? 0)}</span></div>
                  </>
                )}
                <div className="flex justify-between"><span>Status</span><span>{PAY_LABEL[receipt.payStatus]}</span></div>
              </div>
              <div className="text-center mt-4">
                <p>{receipt.name}</p>
                {receipt.tableNo && <p>Meja {receipt.tableNo}</p>}
                <p className="mt-2">Terima kasih</p>
              </div>
              <div className="flex gap-2 mt-4 no-print">
                <button className="btn-dark flex-1" onClick={() => window.print()}>Cetak / Simpan PDF</button>
                <button className="btn-ghost" onClick={() => setReceipt(null)}>Selesai</button>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <p className="overline-b">Kelola</p>
          <h1 className="h-serif text-3xl mt-1">Pesanan</h1>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nomor / nama" data-testid="cari-pesanan" className="input-b max-w-xs" />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <button key={f.id} data-testid={`filter-pesanan-${f.id}`} onClick={() => setFilter(f.id)} className={`pill ${filter === f.id ? 'pill-on' : 'pill-off'}`}>{f.label}</button>
        ))}
      </div>

      <div className="space-y-3" data-testid="daftar-pesanan">
        {list.map((o) => (
          <div key={o.id} className="card-b !p-4 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <p className="font-bold text-[#14452F]" data-testid={`pesanan-${o.number}`}>#{orderNo(o)} <span className="text-xs font-normal text-[#4B6B5B]">· {o.source === 'kasir' ? 'Kasir manual' : 'Website'} · {TYPE_LABEL[o.type]} · {o.pickupConfirmed ?? o.pickupTime}</span></p>
                <p className="text-xs text-[#4B6B5B]">{o.name} · {o.phone}{o.date ? ` · ${o.date}` : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${o.payStatus === 'lunas' ? 'bg-[#2E7D32] text-white' : o.payStatus === 'verifikasi' ? 'bg-[#D48806] text-white' : o.payStatus === 'ditolak' ? 'bg-[#D32F2F] text-white' : 'bg-[#E0EBE4] text-[#4B6B5B]'}`}>{PAY_LABEL[o.payStatus]}</span>
                <span className={o.status === 'dibatalkan' ? 'badge-red' : 'badge-green'}>{STATUS_LABEL[o.status]}</span>
                <button className="btn-ghost btn-sm" data-testid={`btn-detail-${o.number}`} onClick={() => setOpenId(openId === o.id ? null : o.id)}>{openId === o.id ? 'Tutup' : 'Detail'}</button>
              </div>
            </div>

            {openId === o.id && (
              <div className="border-t border-[#E0EBE4] pt-3 grid md:grid-cols-2 gap-4 text-sm" data-testid={`detail-${o.number}`}>
                <div className="space-y-1.5">
                  <p className="font-bold text-[#14452F]">Rincian</p>
                  {o.items.map((it) => <div key={it.menuId} className="flex justify-between gap-3"><span>{it.name} ×{it.qty}</span><span>{rp(it.price * it.qty)}</span></div>)}
                  <div className="flex justify-between text-[#4B6B5B]"><span>Subtotal</span><span>{rp(o.subtotal)}</span></div>
                  {o.discount > 0 && <div className="flex justify-between text-[#D32F2F]"><span>Promo</span><span>-{rp(o.discount)}</span></div>}
                  {o.courier && <div className="flex justify-between"><span>Ongkir</span><span>{o.shippingFee === null ? 'Belum diisi' : rp(o.shippingFee)}</span></div>}
                  <div className="flex justify-between font-bold border-t border-[#E0EBE4] pt-1"><span>Total (cocokkan dengan bukti)</span><span>{rp(o.total)}</span></div>
                  <p className="text-xs text-[#4B6B5B]">Metode: {METHOD_LABEL[o.payment]}{o.tableNo ? ` · Meja ${o.tableNo}` : ''}{o.people ? ` · ${o.people} orang` : ''}{o.change !== undefined ? ` · Diterima ${rp(o.cashReceived ?? 0)}, kembali ${rp(o.change)}` : ''}</p>
                  {o.note && <p className="text-xs text-[#4B6B5B]">Catatan: {o.note}</p>}
                  {o.courier && <p className="text-xs text-[#4B6B5B]">Kurir: {o.courier} · {o.address}</p>}
                  {o.cancelReason && <p className="text-xs text-[#D32F2F]">Dibatalkan: {o.cancelReason}</p>}
                  <p className="font-bold text-[#14452F] pt-2">Riwayat Status</p>
                  {o.logs.map((l, i) => (
                    <p key={i} className="text-[11px] text-[#4B6B5B]">{new Date(l.at).toLocaleString('id-ID')} · {l.from ? `${STATUS_LABEL[l.from]} → ` : ''}{STATUS_LABEL[l.to]} · {l.by}{l.note ? ` · ${l.note}` : ''}</p>
                  ))}
                </div>
                <div className="space-y-3">
                  {o.proof && (
                    <div>
                      <p className="font-bold text-[#14452F] mb-1">Bukti Pembayaran</p>
                      <a href={o.proof} target="_blank" rel="noreferrer"><img src={o.proof} alt="Bukti pembayaran" data-testid={`bukti-${o.number}`} className="h-32 rounded-xl border border-[#E0EBE4]" /></a>
                    </div>
                  )}
                  {o.status === 'konfirmasi-ongkir' && kelola && (
                    <div className="flex gap-2">
                      <input type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value.replace(/^0+(?=\d)/, ''))} placeholder="Ongkir (Rp)" data-testid={`input-ongkir-${o.number}`} className="input-b" />
                      <button className="btn-dark btn-sm shrink-0" data-testid={`btn-ongkir-${o.number}`} onClick={() => { void run(() => s.setShippingFee(o.id, Number(fee)), 'Ongkir tersimpan, total diperbarui'); setFee(''); }}>Simpan Ongkir</button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(o.payment === 'kasir' || o.source === 'kasir') && (
                      <button className="btn-dark btn-sm" data-testid={`btn-struk-${o.number}`} onClick={() => setReceipt(o)}>Pratinjau Struk</button>
                    )}
                    {o.payStatus === 'verifikasi' && bayar && <>
                      <button className="btn-green btn-sm" data-testid={`btn-verifikasi-${o.number}`} disabled={busy} onClick={() => { void run(() => s.verifyPayment(o.id), 'Pembayaran diverifikasi lunas'); }}>Verifikasi Lunas</button>
                      <button className="btn-ghost btn-sm !text-[#D32F2F]" data-testid={`btn-tolak-bukti-${o.number}`} disabled={busy} onClick={() => ask('Alasan menolak bukti bayar:', (t) => { void run(() => s.rejectPayment(o.id, t), 'Bukti bayar ditolak'); })}>Tolak Bukti</button>
                    </>}
                    {bayar && (o.payStatus === 'belum' || o.payStatus === 'ditolak') && o.status !== 'dibatalkan' && o.status !== 'konfirmasi-ongkir' && (
                      <button className="btn-green btn-sm" data-testid={`btn-lunas-${o.number}`} disabled={busy} onClick={() => { void run(() => s.markPaid(o.id), 'Ditandai lunas'); }}>Tandai Lunas</button>
                    )}
                    {kelola && o.status !== 'selesai' && o.status !== 'dibatalkan' && (
                      <button className="btn-ghost btn-sm" data-testid={`btn-jam-${o.number}`} disabled={busy} onClick={() => ask('Jam ambil / tiba yang dikonfirmasi (contoh 12.30):', (t) => { void run(() => s.setPickupConfirmed(o.id, t), 'Jam dikonfirmasi'); })}>Ubah Jam Ambil</button>
                    )}
                    {o.status === 'menunggu' && (
                      <button className="btn-dark btn-sm" data-testid={`btn-dapur-${o.number}`} disabled={busy} onClick={() => { void run(() => s.forwardToKitchen(o.id), 'Diteruskan ke dapur'); }}>Teruskan ke Dapur</button>
                    )}
                    {o.status === 'diproses' && (
                      <button className="btn-red btn-sm" data-testid={`btn-selesai-${o.number}`} disabled={busy} onClick={() => { void run(() => s.completeOrder(o.id), 'Ditandai selesai'); }}>Tandai Selesai</button>
                    )}
                    {kelola && ['menunggu', 'konfirmasi-ongkir', 'diproses'].includes(o.status) && (
                      <button className="btn-ghost btn-sm !text-[#D32F2F]" data-testid={`btn-batal-${o.number}`} disabled={busy} onClick={() => ask('Alasan pembatalan (wajib):', (t) => { void run(() => s.cancelOrder(o.id, t), 'Pesanan dibatalkan'); })}>Batalkan</button>
                    )}
                    {o.phone !== '-' && <a className="btn-ghost btn-sm" href={waLink(o)} target="_blank" rel="noreferrer" data-testid={`btn-wa-${o.number}`}>Kabari via WA</a>}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
        {list.length === 0 && <div className="card-b text-center text-sm text-[#4B6B5B]" data-testid="pesanan-kosong">Belum ada pesanan pada filter ini.</div>}
      </div>
    </div>
  );
}
