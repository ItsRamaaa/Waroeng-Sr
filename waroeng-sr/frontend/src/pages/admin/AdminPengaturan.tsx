import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { useStore, readImage, type Settings } from '@/lib/store';
import { toast } from 'sonner';

export default function AdminPengaturan() {
  const [loaded, setLoaded] = useState<Settings | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    apiGet<Settings>('/settings').then(setLoaded).catch(() => setFailed(true));
  }, []);
  if (failed) return <p className="text-sm text-[#D32F2F]">Pengaturan gagal dimuat. Muat ulang halaman.</p>;
  if (!loaded) return <p className="text-sm text-[#4B6B5B]">Memuat…</p>;
  return <SettingsForm initial={loaded} />;
}

function SettingsForm({ initial }: { initial: Settings }) {
  const { saveSettings } = useStore();
  const [f, setF] = useState<Settings>(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setF((p) => ({ ...p, [k]: v }));

  const onQris = (file: File | null) => {
    if (!file) return;
    readImage(file, 5_000_000, 1200).then((d) => set('qris', d)).catch((e: Error) => toast.error(e.message));
  };

  const save = async () => {
    if (busy) return;
    const jam = /^([01]\d|2[0-3])[.:][0-5]\d$/;
    if (!jam.test(f.openHour) || !jam.test(f.closeHour)) { toast.error('Format jam harus JJ.MM, contoh 09.00'); return; }
    if (f.openHour.replace(':', '.') >= f.closeHour.replace(':', '.')) { toast.error('Jam buka harus lebih awal dari jam tutup.'); return; }
    if (f.paketQuota < 1 || f.maxGuests < 1 || f.preOrderDays < 1 || f.minDelay < 0 || f.holdMinutes < 0) { toast.error('Angka pengaturan tidak valid.'); return; }
    if (!/^62\d{8,13}$/.test(f.wa)) { toast.error('Nomor WhatsApp harus format 62xxx.'); return; }
    setBusy(true);
    const r = await saveSettings(f);
    if (r.ok) {
      // Ambil alamat QRIS yang baru agar tidak diunggah dua kali.
      try { setF(await apiGet<Settings>('/settings')); } catch { /* form tetap seperti semula */ }
      toast.success('Pengaturan tersimpan');
    } else toast.error(r.error);
    setBusy(false);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="overline-b">Resto</p>
        <h1 className="h-serif text-3xl mt-1">Pengaturan</h1>
      </div>

      <div className="card-b space-y-4" data-testid="form-pengaturan">
        <h3 className="font-heading font-bold text-xl text-[#14452F]">QRIS</h3>
        <div className="flex items-center gap-4">
          <img src={f.qris} alt="QRIS" className="w-28 rounded-xl border border-[#E0EBE4]" data-testid="qris-preview" />
          <div className="space-y-2 min-w-0 flex-1">
            <input type="file" accept="image/*" onChange={(e) => onQris(e.target.files?.[0] ?? null)} data-testid="input-qris" className="w-full max-w-full text-xs text-[#4B6B5B] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#14452F] file:text-white cursor-pointer" />
            <p className="text-[11px] text-[#4B6B5B]">QRIS statis (GoPay Merchant, a.n. Tengkleng Djowo Mbah Sum). Tampil di halaman pembayaran pelanggan.</p>
          </div>
        </div>
      </div>

      <div className="card-b space-y-4">
        <h3 className="font-heading font-bold text-xl text-[#14452F]">Penerimaan Pesanan</h3>
        <div className="flex flex-wrap gap-5">
          {([
            ['acceptTakeaway', 'Bawa Pulang'],
            ['acceptDinein', 'Makan di Tempat'],
            ['acceptDelivery', 'Kirim / Hantaran'],
          ] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} data-testid={`toggle-${k}`} className="w-4 h-4 accent-[#14452F]" />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label-b">Jeda Minimum Pesanan (menit)</label>
            <input type="number" placeholder="0" min={0} value={f.minDelay || ''} onChange={(e) => set('minDelay', Number(e.target.value))} data-testid="input-min-delay" className="input-b" />
          </div>
          <div>
            <label className="label-b">Kuota Paket per Hari</label>
            <input type="number" placeholder="0" min={1} value={f.paketQuota || ''} onChange={(e) => set('paketQuota', Number(e.target.value))} data-testid="input-kuota-paket" className="input-b" />
          </div>
          <div>
            <label className="label-b">Pre-order minimal H- (hari)</label>
            <input type="number" placeholder="0" min={1} value={f.preOrderDays || ''} onChange={(e) => set('preOrderDays', Number(e.target.value))} data-testid="input-preorder" className="input-b" />
          </div>
        </div>
      </div>

      <div className="card-b space-y-4">
        <h3 className="font-heading font-bold text-xl text-[#14452F]">Reservasi & Pembayaran</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label-b">Maksimal Tamu per Reservasi</label>
            <input type="number" placeholder="0" min={1} value={f.maxGuests || ''} onChange={(e) => set('maxGuests', Number(e.target.value))} data-testid="input-max-tamu" className="input-b" />
          </div>
          <div>
            <label className="label-b">Meja Ditahan (menit)</label>
            <input type="number" placeholder="0" min={0} value={f.holdMinutes || ''} onChange={(e) => set('holdMinutes', Number(e.target.value))} data-testid="input-hold" className="input-b" />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={f.requirePaidQris} onChange={(e) => set('requirePaidQris', e.target.checked)} data-testid="toggle-qris-lunas" className="w-4 h-4 accent-[#14452F]" />
          <span>Pesanan QRIS harus lunas sebelum diteruskan ke dapur</span>
        </label>
      </div>

      <div className="card-b space-y-4">
        <h3 className="font-heading font-bold text-xl text-[#14452F]">Kontak & Link</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label-b">Link GoFood</label>
            <input value={f.gofood} onChange={(e) => set('gofood', e.target.value)} data-testid="input-gofood" className="input-b" />
          </div>
          <div>
            <label className="label-b">Link GrabFood</label>
            <input value={f.grabfood} onChange={(e) => set('grabfood', e.target.value)} data-testid="input-grabfood" className="input-b" />
          </div>
          <div>
            <label className="label-b">Link Instagram</label>
            <input value={f.instagram ?? ''} onChange={(e) => set('instagram', e.target.value)} data-testid="input-instagram" className="input-b" />
          </div>
          <div>
            <label className="label-b">Jam Buka</label>
            <input value={f.openHour} onChange={(e) => set('openHour', e.target.value)} data-testid="input-jam-buka" className="input-b" />
          </div>
          <div>
            <label className="label-b">Jam Tutup</label>
            <input value={f.closeHour} onChange={(e) => set('closeHour', e.target.value)} data-testid="input-jam-tutup" className="input-b" />
          </div>
          <div>
            <label className="label-b">WhatsApp (format 62xxx)</label>
            <input value={f.wa} onChange={(e) => set('wa', e.target.value)} data-testid="input-wa" className="input-b" />
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <button className="btn-red" data-testid="btn-simpan-pengaturan" disabled={busy} onClick={() => { void save(); }}>{busy ? 'Menyimpan…' : 'Simpan Pengaturan'}</button>
      </div>
    </div>
  );
}
