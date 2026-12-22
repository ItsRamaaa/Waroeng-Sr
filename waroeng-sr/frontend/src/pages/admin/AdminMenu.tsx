import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useStore, rp, menuPhoto, readImage, RECTIMES, type MenuItem, type RecTime } from '@/lib/store';
import { toast } from 'sonner';
import { apiPostForm } from '@/lib/api';
import { dataUrlToFile, errorMessage } from '@/lib/customerApi';

const empty = (): MenuItem => ({ id: Math.random().toString(36).slice(2, 10), name: '', category: '', desc: '', price: 0, bestSeller: false, available: true, recTimes: [] });

export default function AdminMenu() {
  const { menu, upsertMenu, deleteMenu, categories, upsertCategory } = useStore();
  const [newCat, setNewCat] = useState('');
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [open, setOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<{ ok: true } | { ok: false; error: string }>, msg: string) => {
    if (busy) return false;
    setBusy(true);
    const r = await action();
    setBusy(false);
    if (r.ok) toast.success(msg); else toast.error(r.error);
    return r.ok;
  };

  const [uploading, setUploading] = useState(false);
  const pickPhoto = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', await dataUrlToFile(await readImage(f), 'menu.jpg'));
      const { path } = await apiPostForm<{ path: string }>('/menu/photo', form);
      setEditing((cur) => (cur ? { ...cur, photo: path } : cur));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };
  const openForm = (m?: MenuItem) => { setEditing(m ? { ...m } : { ...empty(), category: categories.find((c) => c.active)?.name ?? '' }); setOpen(true); };
  const save = async () => {
    if (!editing) return;
    if (!editing.name.trim() || editing.price <= 0) { toast.error('Isi nama dan harga menu.'); return; }
    if (menu.some((m) => m.id !== editing.id && m.name.trim().toLowerCase() === editing.name.trim().toLowerCase())) { toast.error('Nama menu sudah ada.'); return; }
    const old = menu.find((m) => m.id === editing.id);
    // Saat nama diganti, foto lama tetap dipakai
    const photo = editing.photo?.trim() || (old && old.name !== editing.name ? menuPhoto(old) : undefined);
    if (await run(() => upsertMenu({ ...editing, name: editing.name.trim(), photo }), 'Menu tersimpan')) setOpen(false);
  };
  const toggleRec = (t: RecTime) => {
    if (!editing) return;
    setEditing({ ...editing, recTimes: editing.recTimes.includes(t) ? editing.recTimes.filter((x) => x !== t) : [...editing.recTimes, t] });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <p className="overline-b">Buku Menu</p>
          <h1 className="h-serif text-3xl mt-1">Kelola Menu</h1>
        </div>
        <button className="btn-red" data-testid="btn-tambah-menu" onClick={() => openForm()}><Plus className="w-4 h-4" /> Tambah Menu</button>
      </div>

      {/* Alur kelola kategori menu */}
      <div className="card-b space-y-3" data-testid="kelola-kategori">
        <p className="font-bold text-[#14452F]">Kategori</p>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button key={c.id} onClick={() => { void run(() => upsertCategory({ ...c, active: !c.active }), 'Kategori diperbarui'); }} className={`pill ${c.active ? 'pill-on' : 'pill-off line-through'}`} title="Klik untuk aktif/nonaktif">{c.name}</button>
          ))}
        </div>
        <div className="flex gap-2 max-w-md">
          <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Kategori baru" data-testid="input-kategori-baru" className="input-b" />
          <button className="btn-dark btn-sm shrink-0" data-testid="btn-tambah-kategori" onClick={() => {
            if (!newCat.trim() || categories.some((c) => c.name.toLowerCase() === newCat.trim().toLowerCase())) { toast.error('Nama kategori kosong atau sudah ada.'); return; }
            void run(() => upsertCategory({ id: '', name: newCat.trim(), active: true }), 'Kategori ditambahkan').then((ok) => { if (ok) setNewCat(''); });
          }}>Tambah</button>
        </div>
      </div>

      <div className="card-b !p-0 overflow-hidden" data-testid="tabel-menu">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[#F2FBF5]"><tr><th className="th-b">Nama</th><th className="th-b">Kategori</th><th className="th-b">Harga</th><th className="th-b">Tersedia</th><th className="th-b">Best Seller</th><th className="th-b">Aksi</th></tr></thead>
            <tbody>
              {menu.map((m) => (
                <tr key={m.id} className="border-t border-[#E0EBE4]" data-testid={`menu-row-${m.id}`}>
                  <td className="td-b font-bold">{m.name}</td>
                  <td className="td-b">{m.category}</td>
                  <td className="td-b">{rp(m.price)}</td>
                  <td className="td-b">{m.available ? '✓' : '✗'}</td>
                  <td className="td-b">{m.bestSeller ? <span className="badge-red">Best Seller</span> : '-'}</td>
                  <td className="td-b">
                    <div className="flex gap-2">
                      <button className="btn-ghost btn-sm" data-testid={`btn-edit-${m.id}`} onClick={() => openForm(m)}><Pencil className="w-3.5 h-3.5" /> Edit</button>
                      <button className="btn-ghost btn-sm !text-[#D32F2F]" data-testid={`btn-hapus-${m.id}`} onClick={() => { if (!window.confirm(`Hapus menu ${m.name}?`)) return; void run(() => deleteMenu(m.id), 'Menu dihapus'); }}><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-6" data-testid="form-menu-overlay" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-3xl p-6 w-full max-w-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-heading font-bold text-2xl text-[#14452F]" data-testid="form-menu-title">{menu.some((m) => m.id === editing.id) ? 'Edit Menu' : 'Tambah Menu'}</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label-b">Nama</label>
                <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} data-testid="input-menu-nama" className="input-b" />
              </div>
              <div>
                <label className="label-b">Kategori</label>
                <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} data-testid="input-menu-kategori" className="input-b">
                  {categories.filter((c) => c.active).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label-b">Harga (Rp)</label>
                <input type="number" placeholder="0" min={0} value={editing.price || ''} onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })} data-testid="input-menu-harga" className="input-b" />
              </div>
              <div>
                <label className="label-b">Foto (opsional)</label>
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} data-testid="input-menu-foto" className="input-b" />
                {uploading && <p className="text-xs text-[#4B6B5B] mt-1">Mengunggah foto…</p>}
              </div>
            </div>
            <div>
              <label className="label-b">Deskripsi</label>
              <textarea rows={2} value={editing.desc} onChange={(e) => setEditing({ ...editing, desc: e.target.value })} data-testid="input-menu-deskripsi" className="input-b resize-none" />
            </div>
            <div className="flex flex-wrap gap-5">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={editing.available} onChange={(e) => setEditing({ ...editing, available: e.target.checked })} data-testid="input-menu-tersedia" className="w-4 h-4 accent-[#14452F]" />
                <span>Tersedia</span>
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={editing.bestSeller} onChange={(e) => setEditing({ ...editing, bestSeller: e.target.checked })} data-testid="input-menu-bestseller" className="w-4 h-4 accent-[#D32F2F]" />
                <span>Best Seller (tampil di Beranda)</span>
              </label>
            </div>
            <div>
              <span className="label-b">Tampil di Rekomendasi Waktu</span>
              <div className="flex flex-wrap gap-2">
                {RECTIMES.map((t) => (
                  <button key={t.id} type="button" data-testid={`menu-rec-${t.id}`} onClick={() => toggleRec(t.id)} className={`pill ${editing.recTimes.includes(t.id) ? 'pill-on' : 'pill-off'}`}>{t.label} ({t.jam})</button>
                ))}
              </div>
            </div>
            {editing.photo && (
              <div>
                <span className="label-b">Pratinjau</span>
                <img src={editing.photo} alt="Pratinjau menu" className="h-32 rounded-2xl border border-[#E0EBE4] object-cover" data-testid="preview-menu-foto" />
              </div>
            )}
            <div className="flex gap-2 justify-end pt-2">
              <button className="btn-ghost" data-testid="btn-menu-batal" onClick={() => setOpen(false)}>Batal</button>
              <button className="btn-red" data-testid="btn-menu-simpan" disabled={busy || uploading} onClick={() => { void save(); }}>Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
