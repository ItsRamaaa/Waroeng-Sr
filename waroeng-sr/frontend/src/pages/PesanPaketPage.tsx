import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomerLayout from '@/components/CustomerLayout';
import { useStore, rp, orderNo, addDays, wibToday } from '@/lib/store';
import QrisBox from '@/components/QrisBox';
import { toast } from 'sonner';
import { createOrder, dataUrlToFile, errorMessage, type Courier, type OrderPayload } from '@/lib/customerApi';

const UNGGAS = ['Ayam', 'Entok', 'Bebek'];
const SIZE = [
  { id: 'ons', label: '7–9 ons', price: { tempat: 125000, ons: [85000, 160000, 225000], kg: [115000, 220000, 315000] } },
  { id: 'kg', label: '1–1,2 kg', price: { tempat: 150000, ons: [85000, 160000, 225000], kg: [115000, 220000, 315000] } },
];
const KURIR = ['Go Send', 'Grab Express', 'Shopee'];

export default function PesanPaketPage() {
  const { settings } = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'tempat' | 'hantaran'>('tempat');

  // Makan di tempat
  const [unggas, setUnggas] = useState('Ayam');
  const [size, setSize] = useState('ons');
  const [qty, setQty] = useState(1);
  const [tDate, setTDate] = useState('');
  const [tTime, setTTime] = useState('');
  const [people, setPeople] = useState(4);
  const [reserve, setReserve] = useState(false);
  const [pay, setPay] = useState<'kasir' | 'qris'>('kasir');
  const [proof, setProof] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const sizeObj = SIZE.find((s) => s.id === size)!;
  const hargaTempat = sizeObj.price.tempat * qty;
  const minDate = addDays(wibToday(), settings.preOrderDays);

  // Hantaran
  const [weight, setWeight] = useState<'ons' | 'kg'>('ons');
  const [ekor, setEkor] = useState(1);
  const [jAyam, setJAyam] = useState(1);
  const [jEntok, setJEntok] = useState(0);
  const [jBebek, setJBebek] = useState(0);
  const [hDate, setHDate] = useState('');
  const [hTime, setHTime] = useState('');
  const [kirim, setKirim] = useState(false);
  const [courier, setCourier] = useState(KURIR[0]);
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const hargaHantaran = weight === 'ons'
    ? [85000, 160000, 225000][ekor - 1]
    : [115000, 220000, 315000][ekor - 1];
  const totalKomposisi = jAyam + jEntok + jBebek;
  const needProof = !proof && (tab === 'tempat' ? pay === 'qris' : !kirim);

  // Harga, deskripsi, dan kuota dihitung server; browser hanya mengirim pilihan pelanggan.
  const send = async (payload: OrderPayload, proofData?: string) => {
    setBusy(true);
    try {
      const file = proofData ? await dataUrlToFile(proofData) : undefined;
      const order = await createOrder(payload, file);
      toast.success(`Pesanan paket #${orderNo(order)} terkirim!`);
      navigate(`/pesanan-sukses/${order.token}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim() || !phone.trim()) { toast.error('Isi nama dan nomor WhatsApp.'); return; }
    if (tab === 'tempat') {
      if (!tDate || !tTime) { toast.error('Isi tanggal dan jam kedatangan.'); return; }
      void send({
        type: 'paket-tempat', payment: pay, name, phone, note,
        pkg: { date: tDate, time: tTime, unggas, size: size as 'ons' | 'kg', qty: Number(qty), people: Number(people), reserve },
      }, pay === 'qris' ? proof : undefined);
    } else {
      if (!hDate || !hTime) { toast.error(`Isi tanggal dan jam (pre-order paling lambat H-${settings.preOrderDays}).`); return; }
      if (totalKomposisi !== ekor) { toast.error(`Total komposisi (${totalKomposisi}) harus sama dengan jumlah ekor (${ekor}).`); return; }
      if (kirim && !address.trim()) { toast.error('Isi alamat lengkap untuk pengiriman.'); return; }
      void send({
        type: 'paket-hantaran', payment: 'qris', name, phone, note,
        pkg: {
          date: hDate, time: hTime, size: weight, ekor, ayam: jAyam, entok: jEntok, bebek: jBebek,
          courier: kirim ? (courier as Courier) : undefined, address: kirim ? address : '',
        },
      }, kirim ? undefined : proof);
    }
  };

  const namePhone = (
    <div className="grid sm:grid-cols-2 gap-4">
      <div>
        <label className="label-b">Nama Pemesan</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama pemesan" data-testid="input-paket-nama" className="input-b" required />
      </div>
      <div>
        <label className="label-b">Nomor WhatsApp</label>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xx" data-testid="input-paket-wa" className="input-b" required />
      </div>
    </div>
  );
  const noteField = (
    <div>
      <label className="label-b">Catatan</label>
      <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: pedas sedang" data-testid="input-paket-catatan" className="input-b resize-none" />
    </div>
  );

  return (
    <CustomerLayout>
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-6 w-full">
        <h1 className="h-serif text-4xl">Pesan Paket</h1>
        <div className="flex gap-2">
          <button data-testid="tab-paket-tempat" onClick={() => { setTab('tempat'); setProof(undefined); }} className={`pill ${tab === 'tempat' ? 'pill-on' : 'pill-off'}`}>Makan di Tempat</button>
          <button data-testid="tab-paket-hantaran" onClick={() => { setTab('hantaran'); setProof(undefined); }} className={`pill ${tab === 'hantaran' ? 'pill-on' : 'pill-off'}`}>Hantaran</button>
        </div>

        <form onSubmit={submit} className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 card-b space-y-6">
            {tab === 'tempat' ? (
              <>
                <div className="space-y-4">
                  <h3 className="font-heading font-bold text-xl text-[#14452F]">Pilih Paket</h3>
                  <div>
                    <span className="label-b">Jenis Unggas (pilih satu)</span>
                    <div className="flex gap-2">
                      {UNGGAS.map((u) => (
                        <button key={u} type="button" data-testid={`unggas-${u.toLowerCase()}`} onClick={() => setUnggas(u)} className={`pill ${unggas === u ? 'pill-on' : 'pill-off'}`}>{u}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="label-b">Ukuran</span>
                    <div className="flex gap-2">
                      {SIZE.map((s) => (
                        <button key={s.id} type="button" data-testid={`ukuran-${s.id}`} onClick={() => setSize(s.id)} className={`pill ${size === s.id ? 'pill-on' : 'pill-off'}`}>{s.label} — {rp(s.price.tempat)}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="label-b">Jumlah Paket (1 paket untuk 4 orang)</label>
                    <input type="number" placeholder="0" min={1} max={settings.paketQuota} value={qty || ''} onChange={(e) => setQty(Number(e.target.value))} data-testid="input-paket-qty" className="input-b" />
                  </div>
                </div>
                <div className="space-y-4">
                  <h3 className="font-heading font-bold text-xl text-[#14452F]">Kedatangan</h3>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <div>
                      <label className="label-b">Tanggal</label>
                      <input type="date" min={minDate} value={tDate} onChange={(e) => setTDate(e.target.value)} data-testid="input-paket-tanggal" className="input-b" />
                    </div>
                    <div>
                      <label className="label-b">Jam Kedatangan</label>
                      <input type="time" value={tTime} onChange={(e) => setTTime(e.target.value)} data-testid="input-paket-jam" className="input-b" />
                    </div>
                    <div>
                      <label className="label-b">Jumlah Orang</label>
                      <input type="number" placeholder="0" min={1} value={people || ''} onChange={(e) => setPeople(Number(e.target.value))} data-testid="input-paket-orang" className="input-b" />
                    </div>
                  </div>
                  <label className="flex items-center gap-3 text-sm cursor-pointer">
                    <input type="checkbox" checked={reserve} onChange={(e) => setReserve(e.target.checked)} data-testid="input-sekalian-reservasi" className="accent-[#14452F] w-4 h-4" />
                    <span>Sekalian reservasi meja</span>
                  </label>
                </div>
                {namePhone}
                {noteField}
                <div className="space-y-3">
                  <h3 className="font-heading font-bold text-xl text-[#14452F]">Metode Pembayaran</h3>
                  <label className="flex items-center gap-3 text-sm cursor-pointer">
                    <input type="radio" name="payPaket" checked={pay === 'kasir'} onChange={() => setPay('kasir')} className="accent-[#14452F]" />
                    <span>Kasir setelah makan</span>
                  </label>
                  <label className="flex items-center gap-3 text-sm cursor-pointer">
                    <input type="radio" name="payPaket" checked={pay === 'qris'} onChange={() => setPay('qris')} className="accent-[#14452F]" data-testid="paket-bayar-qris" />
                    <span>QRIS (bayar sekarang & unggah bukti)</span>
                  </label>
                  {pay === 'qris' && <QrisBox total={hargaTempat} proof={proof} onProof={setProof} />}
                </div>
              </>
            ) : (
              <>
                <div className="space-y-4">
                  <h3 className="font-heading font-bold text-xl text-[#14452F]">Pilih Paket</h3>
                  <div>
                    <span className="label-b">Berat</span>
                    <div className="flex gap-2">
                      <button type="button" data-testid="berat-ons" onClick={() => setWeight('ons')} className={`pill ${weight === 'ons' ? 'pill-on' : 'pill-off'}`}>7–9 ons</button>
                      <button type="button" data-testid="berat-kg" onClick={() => setWeight('kg')} className={`pill ${weight === 'kg' ? 'pill-on' : 'pill-off'}`}>1–1,2 kg</button>
                    </div>
                  </div>
                  <div>
                    <label className="label-b">Jumlah Ekor</label>
                    <div className="flex gap-2">
                      {[1, 2, 3].map((n) => (
                        <button key={n} type="button" data-testid={`ekor-${n}`} onClick={() => setEkor(n)} className={`pill ${ekor === n ? 'pill-on' : 'pill-off'}`}>{n} ekor</button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="label-b">Ayam</label>
                      <input type="number" placeholder="0" min={0} value={jAyam || ''} onChange={(e) => setJAyam(Number(e.target.value))} data-testid="komposisi-ayam" className="input-b" />
                    </div>
                    <div>
                      <label className="label-b">Entok</label>
                      <input type="number" placeholder="0" min={0} value={jEntok || ''} onChange={(e) => setJEntok(Number(e.target.value))} data-testid="komposisi-entok" className="input-b" />
                    </div>
                    <div>
                      <label className="label-b">Bebek</label>
                      <input type="number" placeholder="0" min={0} value={jBebek || ''} onChange={(e) => setJBebek(Number(e.target.value))} data-testid="komposisi-bebek" className="input-b" />
                    </div>
                  </div>
                  {totalKomposisi !== ekor && <p className="warn-box" data-testid="komposisi-warning">Total komposisi ({totalKomposisi}) harus sama dengan jumlah ekor ({ekor}).</p>}
                </div>
                <div className="space-y-4">
                  <h3 className="font-heading font-bold text-xl text-[#14452F]">Waktu & Penerimaan</h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="label-b">Tanggal (pre-order paling lambat H-{settings.preOrderDays})</label>
                      <input type="date" min={minDate} value={hDate} onChange={(e) => setHDate(e.target.value)} data-testid="input-hantaran-tanggal" className="input-b" />
                    </div>
                    <div>
                      <label className="label-b">Jam</label>
                      <input type="time" value={hTime} onChange={(e) => setHTime(e.target.value)} data-testid="input-hantaran-jam" className="input-b" />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" data-testid="terima-ambil" onClick={() => setKirim(false)} className={`pill ${!kirim ? 'pill-on' : 'pill-off'}`}>Ambil di resto</button>
                    <button type="button" data-testid="terima-kirim" onClick={() => setKirim(true)} className={`pill ${kirim ? 'pill-on' : 'pill-off'}`}>Kirim lewat kurir</button>
                  </div>
                  {kirim && (
                    <div className="grid sm:grid-cols-2 gap-4" data-testid="bagian-kurir">
                      <div>
                        <label className="label-b">Kurir</label>
                        <select value={courier} onChange={(e) => setCourier(e.target.value)} data-testid="input-kurir" className="input-b">
                          {KURIR.map((k) => <option key={k} value={k}>{k}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="label-b">Alamat Lengkap</label>
                        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Jalan, nomor, kota" data-testid="input-alamat" className="input-b" />
                      </div>
                      <p className="warn-box sm:col-span-2">Ongkir ditanggung pembeli. Admin menghitung ongkir dan mengonfirmasi total lewat WhatsApp sebelum pembayaran.</p>
                    </div>
                  )}
                </div>
                {namePhone}
                {noteField}
                <div className="space-y-3">
                  <h3 className="font-heading font-bold text-xl text-[#14452F]">Pembayaran (QRIS)</h3>
                  {kirim ? <p className="warn-box" data-testid="hantaran-qris-nanti">Karena dikirim kurir, QRIS dibayar setelah admin mengonfirmasi ongkir. Unggah bukti di halaman Status Pesanan.</p>
                    : <QrisBox total={hargaHantaran} proof={proof} onProof={setProof} />}
                </div>
              </>
            )}
          </div>

          {/* Ringkasan */}
          <div className="card-b space-y-5 lg:sticky lg:top-24">
            <h3 className="font-heading font-bold text-xl text-[#14452F]">Ringkasan</h3>
            <div className="space-y-3 text-sm">
              {tab === 'tempat' ? (
                <>
                  <div className="flex justify-between text-[#4B6B5B]"><span>{unggas} {sizeObj.label} ×{qty}</span><span className="font-medium text-[#14452F]">{rp(sizeObj.price.tempat)} / paket</span></div>
                  <div className="flex justify-between border-t border-[#E0EBE4] pt-3 items-center"><span className="font-bold text-base text-[#14452F]">Total</span><span className="font-black text-lg text-[#14452F]" data-testid="paket-tempat-total">{rp(hargaTempat)}</span></div>
                  <p className="text-[11px] text-[#4B6B5B]">Termasuk nasi dan es teh untuk {qty * 4} orang.</p>
                </>
              ) : (
                <>
                  <div className="flex justify-between text-[#4B6B5B]"><span>Paket {ekor} ekor ({weight === 'ons' ? '7–9 ons' : '1–1,2 kg'})</span><span className="font-medium text-[#14452F]">{rp(hargaHantaran)}</span></div>
                  <div className="flex justify-between text-xs text-[#4B6B5B]"><span>Ongkir</span><span className="font-bold text-[#D32F2F]">Dikonfirmasi admin</span></div>
                  <div className="flex justify-between border-t border-[#E0EBE4] pt-3 items-center"><span className="font-bold text-base text-[#14452F]">Total sementara</span><span className="font-black text-lg text-[#14452F]" data-testid="paket-hantaran-total">{rp(hargaHantaran)}</span></div>
                  <p className="text-[11px] text-[#4B6B5B]">Bonus kemasan untuk 3 ekor. Harga sama untuk campuran jenis.</p>
                </>
              )}
            </div>
            <button type="submit" disabled={needProof || busy} className="btn-red w-full disabled:opacity-50 disabled:cursor-not-allowed" data-testid="btn-kirim-paket">{busy ? 'Mengirim…' : needProof ? 'Unggah Bukti Bayar Dulu' : 'Kirim Pesanan'}</button>
          </div>
        </form>
      </div>
    </CustomerLayout>
  );
}
