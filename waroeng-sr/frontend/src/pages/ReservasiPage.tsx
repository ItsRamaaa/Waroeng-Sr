import { useState } from 'react';
import { Link } from 'react-router-dom';
import CustomerLayout from '@/components/CustomerLayout';
import { waLink, waReservasiTanya } from '@/lib/wa';
import { useStore, wibToday } from '@/lib/store';
import { toast } from 'sonner';
import { createReservation, errorMessage } from '@/lib/customerApi';

export default function ReservasiPage() {
  const { settings } = useStore();
  const [form, setForm] = useState({ name: '', phone: '', date: '', time: '', people: 2, note: '' });
  const set = (k: string, v: string | number) => setForm((f) => ({ ...f, [k]: v }));
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!form.name || !form.phone || !form.date || !form.time) {
      toast.error('Lengkapi nama, WhatsApp, tanggal, dan waktu.');
      return;
    }
    setBusy(true);
    try {
      const r = await createReservation({ ...form, people: Number(form.people) });
      toast.success(`Reservasi ${r.code} terkirim!`);
      setDone(r.code);
      setForm({ name: '', phone: '', date: '', time: '', people: 2, note: '' });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-8 w-full">
        <div className="text-center space-y-1">
          <p className="overline-b">Reservasi</p>
          <h1 className="h-serif text-4xl">Reservasi Meja</h1>
        </div>
        {done && (
          <div className="card-b text-center space-y-3 border-2 !border-[#2E7D32]" data-testid="reservasi-sukses">
            <p className="text-sm text-[#4B6B5B]">Reservasi terkirim. Simpan kode ini untuk cek status:</p>
            <p className="font-heading font-bold text-3xl text-[#D32F2F]" data-testid="reservasi-sukses-kode">{done}</p>
            <p className="text-xs text-[#4B6B5B]">Status awal: Menunggu konfirmasi admin.</p>
            <Link to={`/status?reservasi=${done}`} className="btn-green" data-testid="btn-cek-status-reservasi">Cek Status Reservasi</Link>
          </div>
        )}
        <div className="grid lg:grid-cols-2 gap-8 items-start">
          <form onSubmit={(e) => { void submit(e); }} className="card-b space-y-4" data-testid="form-reservasi">
            <div>
              <label className="label-b">Nama</label>
              <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Nama pemesan" data-testid="input-reservasi-nama" className="input-b" required />
            </div>
            <div>
              <label className="label-b">Nomor WhatsApp</label>
              <input value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="08xx" data-testid="input-reservasi-wa" className="input-b" required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label-b">Tanggal</label>
                <input type="date" min={wibToday()} value={form.date} onChange={(e) => set('date', e.target.value)} data-testid="input-reservasi-tanggal" className="input-b" required />
              </div>
              <div>
                <label className="label-b">Waktu</label>
                <input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} data-testid="input-reservasi-waktu" className="input-b" required />
              </div>
            </div>
            <div>
              <label className="label-b">Jumlah Orang</label>
              <input type="number" placeholder="0" min={1} value={form.people || ''} onChange={(e) => set('people', Number(e.target.value))} data-testid="input-reservasi-jumlah" className="input-b" />
            </div>
            <div>
              <label className="label-b">Catatan</label>
              <textarea rows={3} value={form.note} onChange={(e) => set('note', e.target.value)} placeholder="Contoh: kursi bayi, area taman" data-testid="input-reservasi-catatan" className="input-b resize-none" />
            </div>
            <button type="submit" disabled={busy} className="btn-red w-full disabled:opacity-50" data-testid="btn-ajukan-reservasi">{busy ? 'Mengirim…' : 'Ajukan Reservasi'}</button>
            <p className="info-box">Status awal reservasi Anda: <b>Menunggu konfirmasi</b>.</p>
          </form>
          <div className="space-y-4">
            <div className="card-b space-y-3">
              <h3 className="font-heading font-bold text-xl text-[#14452F]">Cara Kerja</h3>
              {[
                'Ajukan reservasi lewat formulir ini.',
                'Admin memeriksa dan mengonfirmasi lewat WhatsApp.',
                'Datang sesuai jadwal; meja disiapkan tim kami.',
              ].map((s, i) => (
                <p key={i} className="text-sm text-[#4B6B5B] flex gap-3"><span className="w-6 h-6 rounded-full bg-[#14452F] text-white text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>{s}</p>
              ))}
            </div>
            <div className="card-b">
              <h3 className="font-heading font-bold text-xl text-[#14452F]">Jam Buka</h3>
              <p className="text-sm text-[#4B6B5B] mt-2">Setiap hari {settings.openHour}–{settings.closeHour} WIB</p>
              <a href={waLink(settings.wa, waReservasiTanya())} target="_blank" rel="noreferrer" className="btn-green w-full mt-4">Tanya Lewat WhatsApp</a>
              <Link to="/status?reservasi=" className="btn-ghost w-full mt-2" data-testid="link-cek-reservasi">Cek Status Reservasi</Link>
            </div>
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
}
