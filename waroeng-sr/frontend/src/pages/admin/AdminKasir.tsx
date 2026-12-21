import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore, rp, orderNo, TYPE_LABEL, type Quote } from '@/lib/store';
import { apiPost } from '@/lib/api';
import { toast } from 'sonner';

// Bukti bayar QRIS dari website yang menunggu dicek kasir
function VerifyPanel() {
  const { orders, verifyPayment, rejectPayment } = useStore();
  const list = orders.filter((o) => o.payStatus === 'verifikasi' && o.status !== 'dibatalkan');
  const done = async (action: Promise<{ ok: boolean; error?: string }>, msg: string) => {
    const r = await action;
    if (r.ok) toast.success(msg); else toast.error(r.error);
  };
  return (
    <div className="card-b space-y-3" data-testid="kasir-verifikasi">
      <p className="font-bold text-[#14452F]">Bukti Bayar QRIS Menunggu Dicek ({list.length})</p>
      {list.length === 0 && <p className="text-xs text-[#4B6B5B]">Tidak ada bukti bayar baru.</p>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {list.map((o) => (
          <div key={o.id} className="border border-[#E0EBE4] rounded-2xl p-3 flex gap-3" data-testid={`kasir-bukti-${o.number}`}>
            <a href={o.proof} target="_blank" rel="noreferrer" className="shrink-0"><img src={o.proof} alt="Bukti bayar" className="w-20 h-24 object-cover rounded-xl border border-[#E0EBE4]" /></a>
            <div className="text-xs space-y-1 min-w-0 flex-1">
              <p className="font-bold text-sm text-[#14452F]">#{orderNo(o)}</p>
              <p className="text-[#4B6B5B] truncate">{o.name} · {TYPE_LABEL[o.type]}</p>
              <p>Harus dibayar: <b>{rp(o.total)}</b></p>
              <div className="flex gap-1.5 pt-1">
                <button className="btn-green btn-sm" data-testid={`kasir-verif-${o.number}`} onClick={() => { void done(verifyPayment(o.id), 'Pembayaran lunas'); }}>Sesuai</button>
                <button className="btn-ghost btn-sm !text-[#D32F2F]" data-testid={`kasir-tolak-${o.number}`} onClick={() => { const t = window.prompt('Alasan menolak bukti:'); if (t !== null) void done(rejectPayment(o.id, t.trim()), 'Bukti ditolak'); }}>Tolak</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AdminKasir() {
  const { menu, createKasirOrder, quote, categories } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Semua');
  const [type, setType] = useState<'makan-tempat' | 'bawa-pulang'>('makan-tempat');
  const [tableNo, setTableNo] = useState('');
  const [name, setName] = useState('');
  const [payment, setPayment] = useState<'tunai' | 'qris'>('tunai');
  const [received, setReceived] = useState('');
  const [sel, setSel] = useState<Record<string, number>>({});

  const items = useMemo(() => {
    let list = menu.filter((m) => m.available);
    if (cat !== 'Semua') list = list.filter((m) => m.category === cat);
    const query = q.trim().toLowerCase();
    if (query) list = list.filter((m) => m.name.toLowerCase().includes(query));
    return list;
  }, [menu, cat, q]);

  const orderItems = Object.entries(sel).filter(([, qty]) => qty > 0).map(([menuId, qty]) => {
    const m = menu.find((x) => x.id === menuId)!;
    return { menuId, name: m.name, price: m.price, qty };
  });
  const subtotal = orderItems.reduce((a, i) => a + i.price * i.qty, 0);
  // Total dari server; hitungan lokal hanya sementara menunggu jawaban.
  const cartKey = JSON.stringify(orderItems.map((i) => ({ menuId: i.menuId, qty: i.qty })));
  const [serverQuote, setServerQuote] = useState<{ key: string; q: Quote } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    apiPost<Quote>('/orders/quote', { items: JSON.parse(cartKey) })
      .then((q) => { if (alive) setServerQuote({ key: cartKey, q }); })
      .catch(() => { /* pakai hitungan lokal */ });
    return () => { alive = false; };
  }, [cartKey]);
  const { promo, discount, total } = serverQuote?.key === cartKey ? serverQuote.q : quote(orderItems);
  const kembalian = Math.max(0, Number(received || 0) - total);

  const setQty = (id: string, d: number) => setSel((s) => ({ ...s, [id]: Math.max(0, (s[id] ?? 0) + d) }));

  const submit = async () => {
    if (busy) return;
    if (orderItems.length === 0) { toast.error('Pilih minimal satu menu.'); return; }
    setBusy(true);
    const r = await createKasirOrder({
      type, payment, items: orderItems.map((it) => ({ menuId: it.menuId, qty: it.qty })),
      name: name.trim(), tableNo: type === 'makan-tempat' ? tableNo.trim() || undefined : undefined,
      cashReceived: payment === 'tunai' ? Number(received || 0) : undefined,
    });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(`Pesanan #WSR-${r.data.number} tersimpan & dikirim ke dapur`);
    setSel({}); setReceived(''); setTableNo(''); setName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="overline-b">Pesanan Manual</p>
        <h1 className="h-serif text-3xl mt-1">Kasir</h1>
      </div>
      <VerifyPanel />
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Kiri: menu */}
        <div className="space-y-4 min-w-0">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari menu…" data-testid="kasir-search" className="input-b" />
          <div className="flex gap-2 overflow-x-auto pb-1">
            {['Semua', ...categories.filter((c) => c.active).map((c) => c.name)].map((c) => (
              <button key={c} data-testid={`kasir-cat-${c.replace(/\s|&/g, '-').toLowerCase()}`} onClick={() => setCat(c)} className={`pill shrink-0 ${cat === c ? 'pill-on' : 'pill-off'}`}>{c}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" data-testid="kasir-menu-grid">
            {items.map((m) => (
              <div key={m.id} className="bg-white rounded-2xl border border-[#E0EBE4] p-3">
                <p className="font-bold text-xs text-[#14452F] leading-tight">{m.name}</p>
                <p className="text-[11px] text-[#4B6B5B] mb-2">{rp(m.price)}</p>
                <button className="btn-green btn-sm w-full" data-testid={`kasir-add-${m.id}`} onClick={() => setQty(m.id, 1)}>+ Tambah</button>
              </div>
            ))}
          </div>
        </div>

        {/* Kanan: pesanan baru */}
        <div className="card-b space-y-4 lg:sticky lg:top-24">
          <div className="flex justify-between items-center">
            <h3 className="font-heading font-bold text-xl text-[#14452F]" data-testid="kasir-nomor">Pesanan Baru</h3>
            <span className="badge-green">Kasir manual</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="label-b">Tipe</span>
              <div className="flex gap-1.5">
                <button data-testid="kasir-tipe-tempat" onClick={() => setType('makan-tempat')} className={`pill ${type === 'makan-tempat' ? 'pill-on' : 'pill-off'}`}>Di Tempat</button>
                <button data-testid="kasir-tipe-bawa" onClick={() => setType('bawa-pulang')} className={`pill ${type === 'bawa-pulang' ? 'pill-on' : 'pill-off'}`}>Bawa Pulang</button>
              </div>
            </div>
            <div>
              <label className="label-b">Nomor Meja</label>
              <input value={tableNo} onChange={(e) => setTableNo(e.target.value)} placeholder="Opsional" data-testid="kasir-meja" className="input-b" disabled={type !== 'makan-tempat'} />
            </div>
          </div>
          <div>
            <label className="label-b">Nama Pelanggan (opsional)</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tamu" data-testid="kasir-nama" className="input-b" />
          </div>

          <div className="space-y-2">
            {orderItems.length === 0 && <p className="text-xs text-[#4B6B5B] text-center py-4" data-testid="kasir-kosong">Belum ada item dipilih.</p>}
            {orderItems.map((it) => (
              <div key={it.menuId} className="flex justify-between items-center border border-[#E0EBE4] rounded-xl p-2.5 text-sm" data-testid={`kasir-item-${it.menuId}`}>
                <span className="font-semibold text-[#14452F]">{it.name} ×{it.qty}</span>
                <span className="flex items-center gap-2">
                  <span>{rp(it.price * it.qty)}</span>
                  <button className="w-6 h-6 rounded-md border border-[#E0EBE4]" data-testid={`kasir-item-minus-${it.menuId}`} onClick={() => setQty(it.menuId, -1)}>−</button>
                  <button className="w-6 h-6 rounded-md border border-[#E0EBE4]" data-testid={`kasir-item-plus-${it.menuId}`} onClick={() => setQty(it.menuId, 1)}>+</button>
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-[#E0EBE4] pt-3 text-sm">
            <div className="flex justify-between text-[#4B6B5B]"><span>Subtotal</span><span>{rp(subtotal)}</span></div>
            {promo && discount > 0 && <div className="flex justify-between text-[#D32F2F] text-xs font-bold"><span>{promo.name}</span><span>-{rp(discount)}</span></div>}
            <div className="flex justify-between font-bold text-base"><span className="text-[#14452F]">Total</span><span className="text-[#14452F]" data-testid="kasir-total">{rp(total)}</span></div>
          </div>

          <div className="space-y-2">
            <span className="label-b">Pembayaran</span>
            <div className="flex gap-2">
              <button data-testid="kasir-bayar-tunai" onClick={() => setPayment('tunai')} className={`pill ${payment === 'tunai' ? 'pill-on' : 'pill-off'}`}>Tunai</button>
              <button data-testid="kasir-bayar-qris" onClick={() => setPayment('qris')} className={`pill ${payment === 'qris' ? 'pill-on' : 'pill-off'}`}>QRIS</button>
            </div>
            {payment === 'tunai' && (
              <div className="grid grid-cols-2 gap-3" data-testid="kasir-tunai">
                <div>
                  <label className="label-b">Uang Diterima</label>
                  <input type="number" placeholder="0" min={0} value={received} onChange={(e) => setReceived(e.target.value.replace(/^0+(?=\d)/, ''))} data-testid="kasir-uang" className="input-b" />
                </div>
                <div>
                  <span className="label-b">Kembalian</span>
                  <p className="font-bold text-lg text-[#14452F] py-2.5" data-testid="kasir-kembalian">{rp(kembalian)}</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <button className="btn-red flex-1" data-testid="kasir-simpan" disabled={busy} onClick={() => { void submit(); }}>{busy ? 'Menyimpan…' : 'Simpan & Kirim ke Dapur'}</button>
            <button className="btn-ghost" data-testid="kasir-batal" onClick={() => { setSel({}); setReceived(''); setName(''); setTableNo(''); navigate('/admin/pesanan'); }}>Batal</button>
          </div>
        </div>
      </div>
    </div>
  );
}
