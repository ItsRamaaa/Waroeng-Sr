import CustomerLayout from '@/components/CustomerLayout';
import { waLink as wa, waWisata } from '@/lib/wa';
import { useStore, rp } from '@/lib/store';
import { PhotoBox } from '@/components/MenuCard';

const PAKET_WISATA = [
  { name: 'Fun Short', durasi: '1 jam', price: 400000, foto: '/foto/wisata/fun-short.jpg' },
  { name: 'Safari / Medium', durasi: '2 jam', price: 600000, foto: '/foto/wisata/safari.jpg' },
  { name: 'Fun Long', durasi: '3 jam', price: 850000, foto: '/foto/wisata/fun-long.jpg' },
];

export default function WisataPage() {
  const { settings } = useStore();
  
  return (
    <CustomerLayout>
      <section className="bg-gradient-to-br from-[#14452F] to-[#0A2418] text-white">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12">
          <p className="text-[#FFD54F] text-xs font-extrabold uppercase tracking-widest">Wisata Sekitar</p>
          <h1 className="font-heading font-bold text-4xl mt-1">Wisata Off Road Baturraden</h1>
          <p className="text-[#C2DDD0] text-sm mt-3 max-w-2xl">Jelajahi perbukitan Baturraden dengan jeep off road, lalu beristirahat menikmati tengkleng di Waroeng SR. Maksimal 3 orang per jeep.</p>
        </div>
      </section>
      <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 space-y-6 w-full">
        <img src="/foto/resto/area-resto.jpeg" alt="Wisata off road Baturraden" className="rounded-3xl w-full h-72 object-cover" />
        <div className="grid md:grid-cols-3 gap-6" data-testid="paket-wisata">
          {PAKET_WISATA.map((p) => (
            <div key={p.name} className="card-b space-y-2">
              <PhotoBox src={p.foto} alt={p.name} className="h-40 rounded-2xl" />
              <p className="overline-b">{p.durasi}</p>
              <h3 className="font-heading font-bold text-2xl text-[#14452F]">{p.name}</h3>
              <p className="font-bold text-xl text-[#D32F2F]">{rp(p.price)}</p>
              <p className="text-xs text-[#4B6B5B]">Maksimal 3 orang per jeep</p>
              <a href={wa(settings.wa, waWisata(p.name))} target="_blank" rel="noreferrer" className="btn-green w-full mt-2">Tanya Lewat WhatsApp</a>
            </div>
          ))}
        </div>
        <p className="info-box">Paket wisata diselenggarakan mitra (Amanah Property Purwokerto). Perlu konfirmasi ketersediaan mitra sebelum kunjungan.</p>
      </div>
    </CustomerLayout>
  );
}
