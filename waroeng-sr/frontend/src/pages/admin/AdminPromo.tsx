import { useState } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { useStore, rp, wibToday, type Promo } from '@/lib/store';
import { toast } from 'sonner';

// Alur promo: buat, ubah, aktif/nonaktif, jadwal tanggal & jam, kuota, berlaku semua menu atau menu tertentu
const empty = (): Promo => ({
  id: Math.random().toString(36).slice(2, 10), name: '', kind: 'nominal', value: 5000, active: true, minBelanja: 0,
  jamMulai: 11, jamSelesai: 14, tglMulai: '', tglSelesai: '', appliesTo: 'all', itemIds: [], quota: null, used: 0,
  createdAt: new Date().toISOString(),
});

const statusOf = (p: Promo) => {
  const today = wibToday();
  if (!p.active) return 'Nonaktif';
  if (p.quota !== null && p.used >= p.quota) return 'Kuota habis';
  if (p.tglSelesai && today > p.tglSelesai) return 'Berakhir';
  if (p.tglMulai && today < p.tglMulai) return 'Terjadwal';
  return 'Aktif';
};

export default function AdminPromo() {
  const { promos, menu, upsertPromo, deletePromo } = useStore();
  const [f, setF] = useState<Promo | null>(null);
  const set = <K extends keyof Promo>(k: K, v: Promo[K]) => setF((p) => (p ? { ...p, [k]: v } : p));

  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<{ ok: true } | { ok: false; error: string }>, msg: string) => {
    if (busy) return false;
    setBusy(true);
    const r = await action();
    setBusy(false);
    if (r.ok) toast.success(msg); else toast.error(r.error);
    return r.ok;
  };

  const save = async () => {
    if (!f) return;
    if (!f.name.trim() || f.value <= 0) { toast.error('Isi nama dan nilai promo.'); return; }
    if (f.kind === 'persen' && f.value > 100) { toast.error('Persen maksimal 100.'); return; }
    if (f.jamSelesai <= f.jamMulai) { toast.error('Jam selesai harus setelah jam mulai.'); return; }
    if (f.tglMulai && f.tglSelesai && f.tglSelesai < f.tglMulai) { toast.error('Tanggal selesai harus setelah tanggal mulai.'); return; }
    if (f.appliesTo === 'items' && !f.itemIds.length) { toast.error('Pilih minimal satu menu.'); return; }
    if (await run(() => upsertPromo(f), 'Promo tersimpan')) setF(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <p className="overline-b">Diskon</p>
          <h1 className="h-serif text-3xl mt-1">Promo</h1>
        </div>
        <button className="btn-red" data-testid="btn-buat-promo" onClick={() => setF(empty())}><Plus className="w-4 h-4" /> Buat Promo</button>
      </div>

      {f && (
        <div className="card-b space-y-4" data-testid="form-promo">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div><label className="label-b">Nama</label><input value={f.name} onChange={(e) => set('name', e.target.value)} data-testid="input-promo-nama" className="input-b" /></div>
            <div>
              <label className="label-b">Jenis</label>
              <select value={f.kind} onChange={(e) => set('kind', e.target.value as Promo['kind'])} data-testid="input-promo-jenis" className="input-b">
                <option value="nominal">Potongan (Rp)</option><option value="persen">Persen (%)</option>
              </select>
            </div>
            <div><label className="label-b">Nilai</label><input type="number" placeholder="0" min={0} value={f.value || ''} onChange={(e) => set('value', Number(e.target.value))} data-testid="input-promo-nilai" className="input-b" /></div>
            <div><label className="label-b">Minimal Belanja (Rp)</label><input type="number" placeholder="0" min={0} value={f.minBelanja || ''} onChange={(e) => set('minBelanja', Number(e.target.value))} data-testid="input-promo-minimal" className="input-b" /></div>
            <div><label className="label-b">Tanggal Mulai</label><input type="date" value={f.tglMulai} onChange={(e) => set('tglMulai', e.target.value)} data-testid="input-promo-tgl-mulai" className="input-b" /></div>
            <div><label className="label-b">Tanggal Selesai</label><input type="date" value={f.tglSelesai} onChange={(e) => set('tglSelesai', e.target.value)} data-testid="input-promo-tgl-selesai" className="input-b" /></div>
            <div><label className="label-b">Jam Mulai (0–23)</label><input type="number" placeholder="0" min={0} max={23} value={f.jamMulai || ''} onChange={(e) => set('jamMulai', Number(e.target.value))} data-testid="input-promo-jam-mulai" className="input-b" /></div>
            <div><label className="label-b">Jam Selesai (1–24)</label><input type="number" placeholder="0" min={1} max={24} value={f.jamSelesai || ''} onChange={(e) => set('jamSelesai', Number(e.target.value))} data-testid="input-promo-jam-selesai" className="input-b" /></div>
            <div><label className="label-b">Kuota (kosong = tanpa batas)</label><input type="number" placeholder="0" min={1} value={f.quota || ''} onChange={(e) => set('quota', e.target.value ? Number(e.target.value) : null)} data-testid="input-promo-kuota" className="input-b" /></div>
            <div>
              <label className="label-b">Berlaku untuk</label>
              <select value={f.appliesTo} onChange={(e) => set('appliesTo', e.target.value as Promo['appliesTo'])} data-testid="input-promo-berlaku" className="input-b">
                <option value="all">Semua menu</option><option value="items">Menu tertentu</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer self-end pb-3">
              <input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} data-testid="input-promo-aktif" className="w-4 h-4 accent-[#14452F]" /> Aktif
            </label>
          </div>
          {f.appliesTo === 'items' && (
            <div className="flex flex-wrap gap-2">
              {menu.map((x) => (
                <button key={x.id} type="button" onClick={() => set('itemIds', f.itemIds.includes(x.id) ? f.itemIds.filter((i) => i !== x.id) : [...f.itemIds, x.id])} className={`pill ${f.itemIds.includes(x.id) ? 'pill-on' : 'pill-off'}`}>{x.name}</button>
              ))}
            </div>
          )}
          <p className="text-[11px] text-[#4B6B5B]">Promo tidak berlaku untuk pesanan paket. Bila beberapa promo berlaku, dipakai potongan terbesar.</p>
          <div className="flex gap-2 justify-end">
            <button className="btn-ghost" onClick={() => setF(null)}>Batal</button>
            <button className="btn-red" data-testid="btn-promo-simpan" disabled={busy} onClick={() => { void save(); }}>Simpan Promo</button>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4" data-testid="daftar-promo">
        {promos.map((p) => (
          <div key={p.id} className="card-b !p-5 space-y-3" data-testid={`promo-${p.name}`}>
            <div className="flex justify-between items-start gap-2">
              <div>
                <p className="font-bold text-[#14452F]">{p.name}</p>
                <p className="text-xs text-[#4B6B5B]">
                  {p.kind === 'nominal' ? `Potongan ${rp(p.value)}` : `Diskon ${p.value}%`} · min. {rp(p.minBelanja)} · {String(p.jamMulai).padStart(2, '0')}.00–{String(p.jamSelesai).padStart(2, '0')}.00
                  {p.tglMulai || p.tglSelesai ? ` · ${p.tglMulai || '…'} s/d ${p.tglSelesai || '…'}` : ''} · {p.appliesTo === 'all' ? 'semua menu' : `${p.itemIds.length} menu`} · terpakai {p.used}{p.quota !== null ? `/${p.quota}` : ''}
                </p>
              </div>
              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${statusOf(p) === 'Aktif' ? 'bg-[#2E7D32] text-white' : statusOf(p) === 'Terjadwal' ? 'bg-[#D48806] text-white' : 'bg-[#E0EBE4] text-[#4B6B5B]'}`} data-testid={`status-promo-${p.name}`}>{statusOf(p)}</span>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost btn-sm" data-testid={`btn-toggle-${p.name}`} onClick={() => { void run(() => upsertPromo({ ...p, active: !p.active }), p.active ? 'Promo dimatikan' : 'Promo diaktifkan'); }}>{p.active ? 'Matikan' : 'Aktifkan'}</button>
              <button className="btn-ghost btn-sm" onClick={() => setF({ ...p })}><Pencil className="w-3.5 h-3.5" /> Ubah</button>
              <button className="btn-ghost btn-sm !text-[#D32F2F]" onClick={() => { if (window.confirm(`Hapus promo ${p.name}?`)) void run(() => deletePromo(p.id), 'Promo dihapus'); }}><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
