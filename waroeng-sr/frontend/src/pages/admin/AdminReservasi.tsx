import { useStore, RES_STATUS_LABEL } from '@/lib/store';
import { waLink, waKabariReservasi } from '@/lib/wa';
import { toast } from 'sonner';

export default function AdminReservasi() {
  const { reservations, decideReservation, settings } = useStore();
  const waText = (r: (typeof reservations)[number]) => waLink(r.phone, waKabariReservasi(r, settings.holdMinutes));

  const decide = async (id: string, status: 'dikonfirmasi' | 'ditolak', reason?: string) => {
    const r = await decideReservation(id, status, reason);
    if (r.ok) toast.success(`Reservasi ${status}`); else toast.error(r.error);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="overline-b">Meja</p>
        <h1 className="h-serif text-3xl mt-1">Reservasi</h1>
      </div>
      <div className="card-b !p-0 overflow-hidden" data-testid="tabel-reservasi">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[#F2FBF5]"><tr><th className="th-b">Nama</th><th className="th-b">Tanggal</th><th className="th-b">Waktu</th><th className="th-b">Jumlah</th><th className="th-b">Catatan</th><th className="th-b">Status</th><th className="th-b">Aksi</th></tr></thead>
            <tbody>
              {reservations.map((r) => (
                <tr key={r.id} className="border-t border-[#E0EBE4]" data-testid={`reservasi-${r.name}`}>
                  <td className="td-b font-bold">{r.code}<br /><span className="font-normal">{r.name}</span>{r.fromPaket && <span className="ml-2 text-[10px] font-bold text-[#D48806] bg-[#FEF3C7] px-2 py-0.5 rounded-full">Dari pesanan paket</span>}</td>
                  <td className="td-b">{r.date}</td>
                  <td className="td-b">{r.time}</td>
                  <td className="td-b">{r.people} orang</td>
                  <td className="td-b text-xs text-[#4B6B5B]">{r.note || '-'}</td>
                  <td className="td-b">
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${r.status === 'dikonfirmasi' ? 'bg-[#2E7D32] text-white' : r.status === 'ditolak' ? 'bg-[#D32F2F] text-white' : 'bg-[#E0EBE4] text-[#4B6B5B]'}`}>
                      {RES_STATUS_LABEL[r.status]}
                    </span>
                  </td>
                  <td className="td-b">
                    {(r.status === 'dikonfirmasi' || r.status === 'ditolak') && (
                      <a className="btn-ghost btn-sm" href={waText(r)} target="_blank" rel="noreferrer" data-testid={`btn-wa-${r.name}`}>Kabari via WA</a>
                    )}
                    {r.status === 'menunggu' && (
                      <div className="flex gap-2">
                        <button className="btn-green btn-sm" data-testid={`btn-konfirmasi-${r.name}`} onClick={() => { void decide(r.id, 'dikonfirmasi'); }}>Konfirmasi</button>
                        <button className="btn-ghost btn-sm !text-[#D32F2F]" data-testid={`btn-tolak-${r.name}`} onClick={() => { const t = window.prompt('Alasan penolakan (opsional):'); if (t !== null) void decide(r.id, 'ditolak', t.trim()); }}>Tolak</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {reservations.length === 0 && <tr><td className="td-b text-[#4B6B5B]" colSpan={7}>Belum ada reservasi.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
