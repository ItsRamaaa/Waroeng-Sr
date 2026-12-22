import { Link } from 'react-router-dom';
import CustomerLayout from '@/components/CustomerLayout';
import { waLink as wa, waPaket } from '@/lib/wa';
import { useStore, rp } from '@/lib/store';

const PAKET_TEMPAT = [
  { label: '7–9 ons', price: 125000 },
  { label: '1–1,2 kg', price: 150000 },
];
const PAKET_HANTARAN = [
  { ekor: '1 ekor', ons: 85000, kg: 115000 },
  { ekor: '2 ekor', ons: 160000, kg: 220000 },
  { ekor: '3 ekor', ons: 225000, kg: 315000 },
];

export default function PaketPage() {
  const { settings } = useStore();
  const waLink = wa(settings.wa, waPaket());
  return (
    <CustomerLayout>
      <section className="bg-gradient-to-br from-[#14452F] to-[#0A2418] text-white">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12">
          <p className="text-[#FFD54F] text-xs font-extrabold uppercase tracking-widest">Paket Panggang & Hantaran</p>
          <h1 className="font-heading font-bold text-4xl mt-1">Panggang Kuali Tradisional</h1>
          <p className="text-[#C2DDD0] text-sm mt-3 max-w-2xl leading-relaxed">Tanpa santan, minyak, dan pengawet. 100% halal. Menerima pesanan aqiqah, arisan, dan silaturahmi keluarga. Pre-order paling lambat H-{settings.preOrderDays}.</p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 py-10 space-y-10 w-full">
        <div className="grid md:grid-cols-2 gap-6">
          <img src="/foto/paket/hantaran.jpeg" alt="Contoh hantaran nasi tumpeng" className="rounded-3xl w-full h-72 object-cover" />
          <img src="/foto/paket/aneka-lauk.jpeg" alt="Aneka lauk untuk acara keluarga" className="rounded-3xl w-full h-72 object-cover" />
        </div>

        <section className="space-y-4">
          <h2 className="h-serif text-3xl">Paket Makan di Tempat (4 orang)</h2>
          <p className="text-sm text-[#4B6B5B]">Termasuk nasi dan es teh. Pilih satu jenis unggas: ayam, entok, atau bebek.</p>
          <div className="grid sm:grid-cols-2 gap-6">
            {PAKET_TEMPAT.map((p) => (
              <div key={p.label} className="card-b flex items-center justify-between">
                <div>
                  <p className="font-bold text-[#14452F]">{p.label}</p>
                  <p className="text-xs text-[#4B6B5B]">1 paket untuk 4 orang</p>
                </div>
                <p className="font-heading font-bold text-2xl text-[#14452F]">{rp(p.price)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="h-serif text-3xl">Paket Hantaran dan Oleh-oleh</h2>
          <p className="text-sm text-[#4B6B5B]">Harga sama untuk campuran jenis. Bonus kemasan untuk 3 ekor.</p>
          <div className="overflow-x-auto rounded-3xl border border-[#E0EBE4] bg-white">
            <table className="w-full" data-testid="tabel-paket-hantaran">
              <thead className="bg-[#F2FBF5]"><tr><th className="th-b">Jumlah</th><th className="th-b">7–9 ons</th><th className="th-b">1–1,2 kg</th></tr></thead>
              <tbody>
                {PAKET_HANTARAN.map((p) => (
                  <tr key={p.ekor} className="border-t border-[#E0EBE4]">
                    <td className="td-b font-bold">{p.ekor}</td>
                    <td className="td-b">{rp(p.ons)}</td>
                    <td className="td-b">{rp(p.kg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card-b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-heading font-bold text-2xl text-[#14452F]">Cara Memesan Paket</h3>
            <p className="text-sm text-[#4B6B5B] mt-1">Pesan lewat website (pre-order H-{settings.preOrderDays}) atau tanya dulu lewat WhatsApp.</p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/pesan-paket" className="btn-red" data-testid="btn-pesan-paket-web">Pesan Paket Lewat Website</Link>
            <a href={waLink} className="btn-ghost">Tanya Lewat WhatsApp</a>
          </div>
        </section>
      </div>
    </CustomerLayout>
  );
}
