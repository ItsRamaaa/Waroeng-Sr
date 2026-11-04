import { useStore, TYPE_LABEL, wibDateOf, wibToday, type OrderStatus } from '@/lib/store';
import { toast } from 'sonner';

const COLUMNS: { id: OrderStatus; label: string; next?: OrderStatus }[] = [
  { id: 'menunggu', label: 'Menunggu', next: 'diproses' },
  { id: 'diproses', label: 'Diproses', next: 'selesai' },
  { id: 'selesai', label: 'Selesai' },
];

export default function AdminDapur() {
  const { orders, forwardToKitchen, completeOrder } = useStore();
  // Antrean dapur: Menunggu & Diproses untuk hari ini (pre-order tanggal depan belum tampil), dan Selesai hari ini
  const today = wibToday();
  const tickets = orders.filter((o) => ((o.status === 'menunggu' || o.status === 'diproses') && (!o.date || o.date <= today))
    || (o.status === 'selesai' && wibDateOf(o.completedAt ?? o.createdAt) === today));
  const upcoming = orders.filter((o) => o.status === 'menunggu' && o.date && o.date > today).length;

  return (
    <div className="space-y-6">
      <div>
        <p className="overline-b">Kanban Dapur</p>
        <h1 className="h-serif text-3xl mt-1">Dapur</h1>
        {upcoming > 0 && <p className="text-xs text-[#4B6B5B] mt-1" data-testid="dapur-preorder-info">{upcoming} pre-order paket untuk tanggal mendatang akan muncul di antrean pada harinya.</p>}
      </div>
      <div className="grid md:grid-cols-3 gap-6 items-start">
        {COLUMNS.map((col) => (
          <div key={col.id} className="bg-white rounded-3xl border border-[#E0EBE4] p-4 space-y-3" data-testid={`dapur-kolom-${col.id}`}>
            <p className="font-bold text-[#14452F] flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${col.id === 'menunggu' ? 'bg-[#D48806]' : col.id === 'diproses' ? 'bg-[#D32F2F] animate-pulse' : 'bg-[#2E7D32]'}`} />
              {col.label} <span className="text-xs font-normal text-[#4B6B5B]">({tickets.filter((t) => t.status === col.id).length})</span>
            </p>
            {tickets.filter((t) => t.status === col.id).map((t) => (
              <div key={t.id} className="border border-[#E0EBE4] rounded-2xl p-3 space-y-1.5" data-testid={`tiket-${t.number}`}>
                <p className="font-bold text-sm text-[#14452F]">#{`WSR-${t.number}`} <span className="text-[10px] font-normal text-[#4B6B5B]">· {TYPE_LABEL[t.type]}</span></p>
                {t.packageDesc && <p className="text-[11px] text-[#4B6B5B]">{t.packageDesc}</p>}
                <ul className="text-xs text-[#142D21] list-disc pl-4">
                  {t.items.map((it) => <li key={it.menuId}>{it.name} ×{it.qty}</li>)}
                </ul>
                <p className="text-[11px] text-[#4B6B5B]">Jam: {t.pickupTime}{t.tableNo ? ` · Meja ${t.tableNo}` : ''}</p>
                {t.note && <p className="text-[11px] text-[#92400E] bg-[#FEF3C7] rounded-lg px-2 py-1">{t.note}</p>}
                {col.next && (
                  <button
                    className="btn-dark btn-sm w-full"
                    data-testid={`btn-${t.number}-ke-${col.next}`}
                    onClick={() => { const r = col.next === 'diproses' ? forwardToKitchen(t.id) : completeOrder(t.id); if (!r.ok) { toast.error(r.error); return; } toast.success(`#${`WSR-${t.number}`} → ${col.next === 'diproses' ? 'Diproses' : 'Selesai'}`); }}
                  >
                    Pindah ke {col.next === 'diproses' ? 'Diproses' : 'Selesai'}
                  </button>
                )}
              </div>
            ))}
            {tickets.filter((t) => t.status === col.id).length === 0 && <p className="text-xs text-[#4B6B5B] py-4 text-center">Tidak ada tiket.</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
