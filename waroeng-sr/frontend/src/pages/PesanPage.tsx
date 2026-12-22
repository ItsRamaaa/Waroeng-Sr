import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import CustomerLayout from '@/components/CustomerLayout';
import { useStore, rp, orderNo, type MenuItem } from '@/lib/store';
import { apiPost } from '@/lib/api';
import QrisBox from '@/components/QrisBox';
import { toast } from 'sonner';
import { createOrder, dataUrlToFile, errorMessage } from '@/lib/customerApi';

export default function PesanPage() {
  const { cartItems, settings, clearCart, cartQuote, addToCart } = useStore();
  const navigate = useNavigate();
  const [orderType, setOrderType] = useState<'bawa-pulang' | 'makan-tempat'>(settings.acceptTakeaway || !settings.acceptDinein ? 'bawa-pulang' : 'makan-tempat');
  const [payment, setPayment] = useState<'kasir' | 'qris'>('kasir');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [asap, setAsap] = useState(true);
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [people, setPeople] = useState(2);
  const [tableNo, setTableNo] = useState('');
  const [proof, setProof] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  // Pengaturan bisa selesai dimuat setelah halaman tampil: pindah dari pilihan yang dinonaktifkan.
  useEffect(() => {
    if (!settings.acceptTakeaway && settings.acceptDinein) setOrderType('makan-tempat');
    else if (!settings.acceptDinein && settings.acceptTakeaway) setOrderType('bawa-pulang');
  }, [settings.acceptTakeaway, settings.acceptDinein, orderType]);

  const [suggested, setSuggested] = useState<MenuItem[]>([]);
  const cartIds = cartItems.map(({ item }) => item.id).join(',');
  useEffect(() => {
    let alive = true;
    setSuggested([]);
    if (cartIds) {
      apiPost<{ items: MenuItem[] }>('/recommendations/together', { ids: cartIds.split(',') })
        .then((r) => { if (alive) setSuggested(r.items); })
        .catch(() => { /* saran bersifat opsional */ });
    }
    return () => { alive = false; };
  }, [cartIds]);

  const { promo, discount, total, subtotal: cartSubtotal } = cartQuote;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (cartItems.length === 0) { toast.error('Keranjang masih kosong.'); return; }
    if (!name.trim() || !phone.trim()) { toast.error('Isi nama dan nomor WhatsApp.'); return; }
    if (payment === 'qris' && !proof) { toast.error('Unggah bukti bayar QRIS terlebih dahulu.'); return; }
    setBusy(true);
    try {
      const file = payment === 'qris' && proof ? await dataUrlToFile(proof) : undefined;
      const order = await createOrder({
        type: orderType, payment, name, phone, note,
        items: cartItems.map(({ item, qty }) => ({ menuId: item.id, qty })),
        pickupAsap: orderType === 'bawa-pulang' ? asap : false,
        pickupTime: time || undefined,
        people: orderType === 'makan-tempat' ? Number(people) : undefined,
        tableNo: tableNo.trim() || undefined,
      }, file);
      clearCart();
      toast.success(`Pesanan #${orderNo(order)} terkirim!`);
      navigate(`/pesanan-sukses/${order.token}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="max-w-6xl mx-auto px-4 py-10 space-y-6 w-full">
        <h1 className="h-serif text-4xl">Pesan Online</h1>

        {cartItems.length === 0 ? (
          <div className="card-b text-center space-y-3 py-10" data-testid="pesan-empty">
            <p className="text-sm text-[#4B6B5B]">Keranjang Anda masih kosong. Pilih menu dulu ya.</p>
            <Link to="/menu" className="btn-red">Lihat Menu</Link>
          </div>
        ) : (
          <form onSubmit={(e) => { void submit(e); }} className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            {/* Kolom kiri */}
            <div className="lg:col-span-2 card-b space-y-6">
              <div className="space-y-3">
                <span className="label-b">Tipe Pesanan</span>
                <div className="flex gap-2">
                  <button type="button" data-testid="tipe-bawa-pulang" onClick={() => setOrderType('bawa-pulang')} disabled={!settings.acceptTakeaway} className={`pill ${orderType === 'bawa-pulang' ? 'pill-on' : 'pill-off'}`}>Bawa Pulang</button>
                  <button type="button" data-testid="tipe-makan-tempat" onClick={() => setOrderType('makan-tempat')} disabled={!settings.acceptDinein} className={`pill ${orderType === 'makan-tempat' ? 'pill-on' : 'pill-off'}`}>Makan di Tempat</button>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label-b">Nama</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama pemesan" data-testid="input-nama" className="input-b" required />
                </div>
                <div>
                  <label className="label-b">Nomor WhatsApp</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xx" data-testid="input-wa" className="input-b" required />
                </div>
              </div>

              {orderType === 'makan-tempat' && (
                <div className="grid sm:grid-cols-2 gap-4" data-testid="bagian-makan-tempat">
                  <div>
                    <label className="label-b">Jam Kedatangan</label>
                    <input type="time" value={time} onChange={(e) => setTime(e.target.value)} data-testid="input-jam-datang" className="input-b" />
                  </div>
                  <div>
                    <label className="label-b">Jumlah Orang</label>
                    <input type="number" placeholder="0" min={1} value={people || ''} onChange={(e) => setPeople(Number(e.target.value))} data-testid="input-jumlah-orang" className="input-b" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label-b">Nomor Meja (opsional)</label>
                    <input value={tableNo} onChange={(e) => setTableNo(e.target.value)} placeholder="Contoh: 7" data-testid="input-nomor-meja" className="input-b" />
                  </div>
                  <p className="warn-box sm:col-span-2">Pesanan ini tidak menjamin meja. Ingin memastikan meja? Ajukan di halaman <Link to="/reservasi" className="underline font-bold">Reservasi Meja</Link>.</p>
                </div>
              )}

              {orderType === 'bawa-pulang' && <div className="space-y-3" data-testid="bagian-jam-ambil">
                <span className="label-b">Jam Ambil</span>
                <label className="flex items-center gap-3 text-sm cursor-pointer">
                  <input type="radio" name="jam" checked={asap} onChange={() => setAsap(true)} className="accent-[#14452F]" />
                  <span>Secepatnya (estimasi {settings.minDelay} menit)</span>
                </label>
                <label className="flex items-center gap-3 text-sm cursor-pointer">
                  <input type="radio" name="jam" checked={!asap} onChange={() => setAsap(false)} className="accent-[#14452F]" />
                  <span>Pilih jam</span>
                </label>
                {!asap && <input type="time" value={time} onChange={(e) => setTime(e.target.value)} data-testid="input-jam-ambil" className="input-b" />}
                <p className="warn-box">Jam ambil dikonfirmasi admin dan bisa dilihat di halaman Status Pesanan.</p>
              </div>}

              <div>
                <label className="label-b">Catatan</label>
                <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: sambal dipisah" data-testid="input-catatan" className="input-b resize-none" />
              </div>

              {/* Pembayaran */}
              <div className="space-y-4 pt-4 border-t border-[#E0EBE4]">
                <h3 className="font-heading font-bold text-xl text-[#14452F]">Metode Pembayaran</h3>
                <label className="flex items-center gap-3 text-sm cursor-pointer">
                  <input type="radio" name="bayar" checked={payment === 'kasir'} onChange={() => setPayment('kasir')} className="accent-[#14452F]" data-testid="bayar-kasir" />
                  <span>Bayar di kasir saat mengambil pesanan</span>
                </label>
                <label className="flex items-center gap-3 text-sm cursor-pointer">
                  <input type="radio" name="bayar" checked={payment === 'qris'} onChange={() => setPayment('qris')} className="accent-[#14452F]" data-testid="bayar-qris" />
                  <span>Bayar dengan QRIS</span>
                </label>
                {payment === 'qris' && <QrisBox total={total} proof={proof} onProof={setProof} />}
              </div>
            </div>

            {/* Ringkasan */}
            <div className="card-b space-y-5 lg:sticky lg:top-24">
              <h3 className="font-heading font-bold text-xl text-[#14452F]">Ringkasan</h3>
              <div className="space-y-3 text-sm" data-testid="ringkasan-item">
                {cartItems.map(({ item, qty }) => (
                  <div key={item.id} className="flex justify-between text-[#4B6B5B]"><span>{item.name} ×{qty}</span><span className="font-medium text-[#14452F]">{rp(item.price * qty)}</span></div>
                ))}
                <div className="flex justify-between border-t border-[#E0EBE4] pt-3 font-bold"><span>Subtotal</span><span>{rp(cartSubtotal)}</span></div>
                {promo && discount > 0 && (
                  <div className="flex justify-between text-[#D32F2F] text-xs font-bold" data-testid="ringkasan-promo"><span>{promo.name}</span><span>-{rp(discount)}</span></div>
                )}
                <div className="flex justify-between border-t border-[#E0EBE4] pt-3 items-center">
                  <span className="font-bold text-base text-[#14452F]">Total</span>
                  <span className="font-black text-lg text-[#14452F]" data-testid="ringkasan-total">{rp(total)}</span>
                </div>
              </div>
              {suggested.length > 0 && (
                <div className="space-y-2 text-sm" data-testid="saran-bersama">
                  <p className="font-bold text-[#14452F]">Sering dipesan bersama</p>
                  {suggested.map((m) => (
                    <div key={m.id} className="flex justify-between items-center gap-2">
                      <span className="text-[#4B6B5B]">{m.name} · {rp(m.price)}</span>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => addToCart(m.id)} aria-label={`Tambah ${m.name}`}>+ Tambah</button>
                    </div>
                  ))}
                </div>
              )}
              <button type="submit" disabled={busy || (payment === 'qris' && !proof)} className="btn-red w-full disabled:opacity-50 disabled:cursor-not-allowed" data-testid="btn-kirim-pesanan">{busy ? 'Mengirim…' : payment === 'qris' && !proof ? 'Unggah Bukti Bayar Dulu' : 'Kirim Pesanan'}</button>
              <p className="text-[11px] text-[#4B6B5B] text-center leading-relaxed">Pesanan antar hanya lewat GoFood / GrabFood. Pesanan website untuk diambil atau dinikmati di resto.</p>
            </div>
          </form>
        )}
      </div>
    </CustomerLayout>
  );
}
