import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import CustomerLayout from '@/components/CustomerLayout';
import MenuCard from '@/components/MenuCard';
import { useStore, periodNow, RECTIMES } from '@/lib/store';
import { toast } from 'sonner';


export default function MenuPage() {
  const { menu, categories, recommend, addToCart } = useStore();
  const navigate = useNavigate();
  const FILTERS = ['Semua', 'Best Seller', ...categories.filter((c) => c.active).map((c) => c.name), 'Paket Hantaran'];
  const [filter, setFilter] = useState('Semua');
  const [q, setQ] = useState('');
  const period = periodNow();
  const periodInfo = RECTIMES.find((r) => r.id === period)!;
  const recs = recommend(period);

  const items = useMemo(() => {
    let list = menu;
    if (filter === 'Best Seller') list = list.filter((m) => m.isBestSeller);
    else if (filter !== 'Semua') list = list.filter((m) => m.category === filter);
    const query = q.trim().toLowerCase();
    if (query) list = list.filter((m) => m.name.toLowerCase().includes(query) || m.desc.toLowerCase().includes(query));
    return list;
  }, [menu, filter, q]);

  return (
    <CustomerLayout>
      <section className="bg-gradient-to-br from-[#14452F] to-[#0A2418] text-white">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12">
          <p className="text-[#FFD54F] text-xs font-extrabold uppercase tracking-widest">Buku Menu</p>
          <h1 className="font-heading font-bold text-4xl mt-1">Menu Waroeng SR</h1>
          <div className="mt-4 bg-white/10 backdrop-blur border border-white/15 rounded-2xl px-4 py-3 inline-flex items-center gap-3 text-sm">
            <span className="bg-[#D32F2F] text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">Rekomendasi {periodInfo.label}</span>
            <span className="text-[#D1E7DD]">{periodInfo.jam}</span>
            <span className="hidden sm:inline text-white/90">· {recs.slice(0, 3).map((m) => m.name).join(', ')}</span>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 py-10 space-y-8 w-full">
        {/* Filter bar */}
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#4B6B5B]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari menu…" data-testid="input-search-menu" className="input-b pl-10" />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {FILTERS.map((f) => (
              <button key={f} data-testid={`filter-${f.replace(/\s|&/g, '-').toLowerCase()}`} onClick={() => (f === 'Paket Hantaran' ? navigate('/paket') : setFilter(f))} className={`pill ${filter === f ? 'pill-on' : 'pill-off'}`}>{f}</button>
            ))}
          </div>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" data-testid="menu-grid">
          {items.map((item) => (
            <MenuCard key={item.id} item={item} onAdd={() => { addToCart(item.id); toast.success(`${item.name} masuk keranjang`); }} />
          ))}
          {items.length === 0 && <p className="text-sm text-[#4B6B5B] col-span-full py-10 text-center">Tidak ada menu yang cocok dengan pencarian.</p>}
        </div>

        <section className="bg-gradient-to-r from-[#113825] to-[#2E7D56] rounded-3xl p-8 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-heading font-bold text-2xl">Mencari paket untuk keluarga atau oleh-oleh?</h3>
            <p className="text-white/80 text-sm mt-1">Ayam, entok, dan bebek panggang kuali tradisional, mulai Rp 85.000.</p>
          </div>
          <Link to="/paket" className="btn-ghost !bg-white shrink-0">Lihat Paket Hantaran</Link>
        </section>
      </div>
    </CustomerLayout>
  );
}
