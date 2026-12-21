import { useState } from 'react';
import { Plus, Pencil, Trash2, History } from 'lucide-react';
import { useStore, stockStatus, type StockItem } from '@/lib/store';
import { toast } from 'sonner';

// Alur stok bahan: tambah, ubah, sesuaikan jumlah (dengan alasan), dan riwayat perubahan
const empty = (): StockItem => ({ id: Math.random().toString(36).slice(2, 10), name: '', unit: 'kg', stock: 0, min: 1 });
const BADGE: Record<string, string> = { Aman: 'bg-[#2E7D32] text-white', 'Hampir habis': 'bg-[#D48806] text-white', Habis: 'bg-[#D32F2F] text-white' };

export default function AdminStok() {
  const { stock, stockLogs, upsertStock, adjustStock, deleteStock } = useStore();
  const [editing, setEditing] = useState<StockItem | null>(null);
  const [logId, setLogId] = useState<string | null>(null);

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
    if (!editing || !editing.name.trim()) { toast.error('Isi nama bahan.'); return; }
    if (await run(() => upsertStock(editing), 'Bahan tersimpan')) setEditing(null);
  };
  const adjust = (s: StockItem) => {
    const change = Number(window.prompt(`Perubahan jumlah ${s.name} (contoh: 5 atau -2):`) ?? '');
    if (!change) return;
    const reason = window.prompt('Alasan (contoh: belanja pasar, terpakai):');
    if (reason === null) return;
    void run(() => adjustStock(s.id, change, reason), 'Stok diperbarui');
  };
  const logs = stockLogs.filter((l) => l.stockId === logId);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <p className="overline-b">Bahan Baku</p>
          <h1 className="h-serif text-3xl mt-1">Stok</h1>
        </div>
        <button className="btn-red" data-testid="btn-tambah-bahan" onClick={() => setEditing(empty())}><Plus className="w-4 h-4" /> Tambah Bahan</button>
      </div>

      <div className="card-b !p-0 overflow-hidden" data-testid="tabel-stok">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[#F2FBF5]"><tr><th className="th-b">Bahan</th><th className="th-b">Stok</th><th className="th-b">Satuan</th><th className="th-b">Batas Minimum</th><th className="th-b">Status</th><th className="th-b">Aksi</th></tr></thead>
            <tbody>
              {stock.map((s) => (
                <tr key={s.id} className="border-t border-[#E0EBE4]" data-testid={`stok-${s.name}`}>
                  <td className="td-b font-bold">{s.name}</td>
                  <td className="td-b">{s.stock}</td>
                  <td className="td-b">{s.unit}</td>
                  <td className="td-b">{s.min}</td>
                  <td className="td-b"><span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${BADGE[stockStatus(s)]}`} data-testid={`status-stok-${s.name}`}>{stockStatus(s)}</span></td>
                  <td className="td-b">
                    <div className="flex gap-2">
                      <button className="btn-dark btn-sm" data-testid={`btn-sesuaikan-${s.name}`} onClick={() => adjust(s)}>± Sesuaikan</button>
                      <button className="btn-ghost btn-sm" data-testid={`btn-ubah-stok-${s.name}`} onClick={() => setEditing({ ...s })}><Pencil className="w-3.5 h-3.5" /> Ubah</button>
                      <button className="btn-ghost btn-sm" data-testid={`btn-riwayat-${s.name}`} onClick={() => setLogId(logId === s.id ? null : s.id)}><History className="w-3.5 h-3.5" /></button>
                      <button className="btn-ghost btn-sm !text-[#D32F2F]" onClick={() => { if (window.confirm(`Hapus bahan ${s.name}?`)) void run(() => deleteStock(s.id), 'Bahan dihapus'); }}><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {logId && (
        <div className="card-b space-y-2" data-testid="riwayat-stok">
          <p className="font-bold text-[#14452F]">Riwayat {stock.find((s) => s.id === logId)?.name}</p>
          {logs.map((l) => (
            <p key={l.id} className="text-xs text-[#4B6B5B]">{new Date(l.at).toLocaleString('id-ID')} · {l.change > 0 ? '+' : ''}{l.change} → {l.after} · {l.reason} · {l.by}</p>
          ))}
          {logs.length === 0 && <p className="text-xs text-[#4B6B5B]">Belum ada perubahan.</p>}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6" onClick={() => setEditing(null)}>
          <div className="bg-white rounded-3xl p-6 w-full max-w-md space-y-4" onClick={(e) => e.stopPropagation()} data-testid="form-stok">
            <h3 className="font-heading font-bold text-2xl text-[#14452F]">Bahan</h3>
            <div><label className="label-b">Nama</label><input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} data-testid="input-bahan-nama" className="input-b" /></div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className="label-b">Stok</label><input type="number" placeholder="0" min={0} value={editing.stock || ''} onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) })} data-testid="input-bahan-stok" className="input-b" /></div>
              <div><label className="label-b">Satuan</label><input value={editing.unit} onChange={(e) => setEditing({ ...editing, unit: e.target.value })} data-testid="input-bahan-satuan" className="input-b" /></div>
              <div><label className="label-b">Batas Min.</label><input type="number" placeholder="0" min={0} value={editing.min || ''} onChange={(e) => setEditing({ ...editing, min: Number(e.target.value) })} data-testid="input-bahan-min" className="input-b" /></div>
            </div>
            <div className="flex gap-2 justify-end">
              <button className="btn-ghost" onClick={() => setEditing(null)}>Batal</button>
              <button className="btn-red" data-testid="btn-bahan-simpan" disabled={busy} onClick={() => { void save(); }}>Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
