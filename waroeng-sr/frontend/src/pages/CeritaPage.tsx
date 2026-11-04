import CustomerLayout from '@/components/CustomerLayout';

export default function CeritaPage() {
  return (
    <CustomerLayout>
      <section className="bg-gradient-to-br from-[#14452F] to-[#0A2418] text-white">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12">
          <p className="text-[#FFD54F] text-xs font-extrabold uppercase tracking-widest">Cerita Kami</p>
          <h1 className="font-heading font-bold text-4xl mt-1">Djowo Mbah Sum</h1>
        </div>
      </section>
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-8 w-full">
        <img src="/foto/resto/area-resto.jpeg" alt="Area Waroeng SR" className="rounded-3xl w-full h-80 object-cover" />
        <div className="space-y-5 text-sm leading-relaxed text-[#4B6B5B]">
          <p><b className="text-[#14452F]">Waroeng SR (Sedoeloer Rejeki)</b> berdiri sejak 2015 di Jl. KS. Tubun No. 2B, Purwokerto Utara. Tumbuh dari dapur keluarga, waroeng ini pindah ke lokasi yang lebih luas di Jl. Raya Baturraden, Rempoah, agar lebih banyak keluarga bisa menikmati masakan bersama.</p>
          <p>Nama <b className="text-[#14452F]">Mbah Sum</b> berasal dari R.Ngt. Suminem, ibu pendiri yang berasal dari Yogyakarta. Resep tengkleng warisan beliau dimasak tanpa santan, tanpa minyak, dan tanpa pengawet — hanya kuali tradisional dan rempah pilihan.</p>
          <p><b className="text-[#14452F]">Tengkleng</b> adalah olahan khas Jogja berbahan daging, jeroan, dan tulang dengan bumbu rempah pekat. Di Waroeng SR, tengkleng dimasak dengan cara yang sama seperti puluhan tahun lalu: sabar, pelan, dan penuh kehangatan.</p>
          <p>Kami berkomitmen 100% halal dan melayani pesanan aqiqah, arisan, serta silaturahmi keluarga lewat paket panggang dan hantaran.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-6">
          <img src="/foto/resto/resto-malam.jpeg" alt="Suasana Waroeng SR di malam hari" className="rounded-3xl w-full h-64 object-cover" />
          <img src="/foto/paket/aneka-lauk.jpeg" alt="Aneka lauk" className="rounded-3xl w-full h-64 object-cover" />
        </div>
      </div>
    </CustomerLayout>
  );
}
