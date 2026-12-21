import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useStore, ROLE_LABEL, type Role, type User } from '@/lib/store';
import { toast } from 'sonner';

// Alur pengelolaan pengguna panel (khusus pemilik)
const empty = (): User => ({ id: Math.random().toString(36).slice(2, 10), name: '', username: '', email: '', password: '', role: 'kasir', active: true });

export default function AdminPengguna() {
  const { users, upsertUser, deleteUser, session } = useStore();
  const [f, setF] = useState<User | null>(null);

  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!f || busy) return;
    setBusy(true);
    const r = await upsertUser(f);
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success('Pengguna tersimpan');
    setF(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <p className="overline-b">Akses Panel</p>
          <h1 className="h-serif text-3xl mt-1">Pengguna</h1>
        </div>
        <button className="btn-red" data-testid="btn-tambah-pengguna" onClick={() => setF(empty())}><Plus className="w-4 h-4" /> Tambah Pengguna</button>
      </div>

      {f && (
        <div className="card-b grid sm:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="form-pengguna">
          <div><label className="label-b">Nama</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="input-pengguna-nama" className="input-b" /></div>
          <div><label className="label-b">Username</label><input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} data-testid="input-pengguna-username" className="input-b" /></div>
          <div><label className="label-b">Email</label><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="input-pengguna-email" className="input-b" /></div>
          <div><label className="label-b">{users.some((u) => u.id === f.id) ? 'Kata Sandi Baru (kosong = tetap)' : 'Kata Sandi (min. 8)'}</label><input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} data-testid="input-pengguna-sandi" className="input-b" /></div>
          <div>
            <label className="label-b">Peran</label>
            <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })} data-testid="input-pengguna-peran" className="input-b">
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer self-end pb-3">
            <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="w-4 h-4 accent-[#14452F]" /> Aktif
          </label>
          <div className="sm:col-span-2 lg:col-span-3 flex gap-2 justify-end">
            <button className="btn-ghost" onClick={() => setF(null)}>Batal</button>
            <button className="btn-red" data-testid="btn-pengguna-simpan" disabled={busy} onClick={() => { void save(); }}>Simpan</button>
          </div>
        </div>
      )}

      <div className="card-b !p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full" data-testid="tabel-pengguna">
            <thead className="bg-[#F2FBF5]"><tr><th className="th-b">Nama</th><th className="th-b">Username</th><th className="th-b">Email</th><th className="th-b">Peran</th><th className="th-b">Status</th><th className="th-b">Aksi</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-[#E0EBE4]" data-testid={`pengguna-${u.username}`}>
                  <td className="td-b font-bold">{u.name}</td>
                  <td className="td-b">{u.username}</td>
                  <td className="td-b">{u.email}</td>
                  <td className="td-b">{ROLE_LABEL[u.role]}</td>
                  <td className="td-b">{u.active ? 'Aktif' : 'Nonaktif'}</td>
                  <td className="td-b">
                    <div className="flex gap-2">
                      <button className="btn-ghost btn-sm" onClick={() => setF({ ...u })}><Pencil className="w-3.5 h-3.5" /></button>
                      {u.id !== session?.userId && (
                        <button className="btn-ghost btn-sm !text-[#D32F2F]" onClick={() => { if (window.confirm(`Hapus pengguna ${u.name}?`)) void deleteUser(u.id).then((r) => { if (r.ok) toast.success('Pengguna dihapus'); else toast.error(r.error); }); }}><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
