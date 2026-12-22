import { MapPin, Clock, Phone, Navigation, ChevronRight } from 'lucide-react';
import CustomerLayout from '@/components/CustomerLayout';
import { waLink as wa, waUmum } from '@/lib/wa';
import { useStore, instagramLabel } from '@/lib/store';

export default function KontakPage() {
  const { settings } = useStore();
  const waLink = wa(settings.wa, waUmum());
  return (
    <CustomerLayout>
      <section className="bg-gradient-to-br from-[#14452F] to-[#0A2418] text-white">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12">
          <p className="text-[#FFD54F] text-xs font-extrabold uppercase tracking-widest">Kunjungi Kami</p>
          <h1 className="font-heading font-bold text-4xl mt-1">Kontak dan Lokasi</h1>
        </div>
      </section>
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-8 w-full">
        {/* Kotak Peta Lokasi dengan Google Maps Embed Real-Time */}
        <div className="card-b p-0 overflow-hidden shadow-sm" data-testid="peta-placeholder">
          <div className="h-80 w-full relative">
            <iframe
              title="Peta Lokasi Waroeng SR"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3956.28690558482!2d109.2388822!3d-7.3646028!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2e655f002d1016d3%3A0x6cb0603336922ce!2sWAROENG%20SR%20SEDOELOER%20REJEKI!5e0!3m2!1sid!2sid!4v1710000000000!5m2!1sid!2sid"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-full"
            />
          </div>
        </div>
        
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card-b space-y-3">
            <h3 className="font-heading font-bold text-xl text-[#14452F] flex items-center gap-2"><MapPin className="w-5 h-5 text-[#2E7D32]" /> Lokasi Sekarang</h3>
            <p className="text-sm text-[#4B6B5B]">Jl. Raya Baturraden, Rempoah, Banyumas</p>
            <h3 className="font-heading font-bold text-xl text-[#14452F] flex items-center gap-2 pt-2"><Clock className="w-5 h-5 text-[#2E7D32]" /> Lokasi Awal (2015)</h3>
            <p className="text-sm text-[#4B6B5B]">Jl. KS. Tubun No. 2B, Purwokerto Utara</p>
            <div className="flex flex-wrap gap-3 pt-3">
              <a href="https://www.google.com/maps/place/WAROENG+SR+SEDOELOER+REJEKI/@-7.3705908,109.2359551,2911m/data=!3m1!1e3!4m6!3m5!1s0x2e655f002d1016d3:0x6cb0603336922ce!8m2!3d-7.3646028!4d109.2388822!16s%2Fg%2F11mrn8ntvw" target="_blank" rel="noopener noreferrer" className="btn-dark"><Navigation className="w-4 h-4" /> Petunjuk Arah</a>
              <a href={waLink} className="btn-green"><Phone className="w-4 h-4" /> WhatsApp 0812-2920-1970</a>
            </div>
          </div>
          <div className="card-b space-y-4">
            <h3 className="font-heading font-bold text-xl text-[#14452F]">Jam & Media Sosial</h3>
            <p className="text-sm text-[#4B6B5B]">Setiap hari {settings.openHour}–{settings.closeHour} WIB</p>
            <a href={settings.instagram || 'https://instagram.com'} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full">{instagramLabel(settings.instagram)}</a>
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#4B6B5B]">Pesan antar lewat:</p>
              <a href={settings.gofood} target="_blank" rel="noopener noreferrer" className="card-b !p-4 flex justify-between items-center hover:shadow-md transition">GoFood <ChevronRight className="w-4 h-4 text-[#2E7D32]" /></a>
              <a href={settings.grabfood} target="_blank" rel="noopener noreferrer" className="card-b !p-4 flex justify-between items-center hover:shadow-md transition">GrabFood <ChevronRight className="w-4 h-4 text-[#2E7D32]" /></a>
            </div>
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
}