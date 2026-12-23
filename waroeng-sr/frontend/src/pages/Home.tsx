import { Link } from "react-router-dom";
import { Star, MapPin, Clock, ShieldCheck, ChevronRight } from "lucide-react";
import CustomerLayout from "@/components/CustomerLayout";
import { waLink as wa, waUmum } from "@/lib/wa";
import MenuCard, { PhotoBox } from "@/components/MenuCard";
import {
  useStore,
  rp,
  periodNow,
  menuPhoto,
  RECTIMES,
  type MenuItem,
} from "@/lib/store";
import { toast } from "sonner";

const STEPS = [
  { n: 1, t: "Pilih Menu", d: "Pilih menu favorit Anda dari daftar menu." },
  { n: 2, t: "Isi Data Pesanan", d: "Nama, WhatsApp, dan jam ambil." },
  { n: 3, t: "Bayar", d: "Di kasir atau QRIS dengan unggah bukti." },
  { n: 4, t: "Ambil / Nikmati", d: "Tunjukkan nomor pesanan di kasir." },
];

export default function Home() {
  const { menu, settings, recommend, addToCart, bannerPromos } = useStore();
  const promo = bannerPromos[0];
  const period = periodNow();
  const periodInfo = RECTIMES.find((r) => r.id === period)!;
  const recs = recommend(period);
  const byRank = (a: MenuItem, b: MenuItem) =>
    (a.salesRank ?? Infinity) - (b.salesRank ?? Infinity);
  const best = menu
    .filter((m) => m.isBestSeller && m.available)
    .sort(byRank)
    .slice(0, 3);
  // Hero: the best-selling food (drinks are skipped). Without sales yet, use a manual best seller.
  const food = menu.filter((m) => m.available && !/minuman/i.test(m.category));
  const featured =
    food.filter((m) => m.salesRank).sort(byRank)[0] ??
    food.find((m) => m.isBestSeller);
  const waLink = wa(settings.wa, waUmum());

  return (
    <CustomerLayout>
      {/* Hero */}
      <section className="bg-gradient-to-br from-[#14452F] via-[#0F3524] to-[#0A2418] text-white">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 bg-[#2E7D32] text-white text-[11px] font-bold px-3 py-1.5 rounded-full uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" /> Masakan Jawa & Yogyakarta
              sejak 2015
            </span>
            <h1 className="font-heading font-bold text-4xl lg:text-5xl leading-tight">
              Hangatnya Rasa Yogyakarta di Rempoah, Baturraden
            </h1>
            <p className="text-[#C2DDD0] text-sm leading-relaxed max-w-md">
              Tengkleng, tongseng, dan aneka masakan khas dari dapur Mbah Sum —
              tanpa santan, tanpa pengawet, 100% halal.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/menu" className="btn-red" data-testid="hero-btn-pesan">
                Pesan Online
              </Link>
              <Link
                to="/reservasi"
                className="inline-flex items-center justify-center bg-white/10 hover:bg-white/20 border border-white/20 backdrop-blur text-white font-bold rounded-xl px-5 py-3 text-sm transition"
                data-testid="hero-btn-reservasi"
              >
                Reservasi Meja
              </Link>
            </div>
            <div className="text-xs text-[#9BB8A9] space-y-1.5">
              <p>Kami juga tersedia di:</p>
              <div className="flex gap-2">
                <a
                  href={settings.gofood}
                  className="bg-white/10 hover:bg-white/20 border border-white/15 rounded-lg px-4 py-2 font-bold text-xs transition"
                >
                  GoFood
                </a>
                <a
                  href={settings.grabfood}
                  className="bg-white/10 hover:bg-white/20 border border-white/15 rounded-lg px-4 py-2 font-bold text-xs transition"
                >
                  GrabFood
                </a>
              </div>
            </div>
            <div className="flex gap-6 pt-2 text-sm">
              <div>
                <p className="font-heading font-bold text-xl">2015</p>
                <p className="text-[11px] text-[#9BB8A9]">Sejak</p>
              </div>
              <div>
                <p className="font-heading font-bold text-xl">100%</p>
                <p className="text-[11px] text-[#9BB8A9]">Halal</p>
              </div>
              <div>
                <p className="font-heading font-bold text-xl">
                  {settings.openHour}–{settings.closeHour}
                </p>
                <p className="text-[11px] text-[#9BB8A9]">Setiap Hari</p>
              </div>
            </div>
          </div>
          <div className="relative">
            {featured ? (
              <PhotoBox
                key={featured.id}
                src={menuPhoto(featured)}
                alt={featured.name}
                className="rounded-3xl w-full h-72 lg:h-96 shadow-2xl"
              />
            ) : (
              <img
                src="/foto/resto/resto-malam.jpeg"
                alt="Suasana Waroeng SR di malam hari"
                className="rounded-3xl w-full h-72 lg:h-96 object-cover shadow-2xl"
              />
            )}
            {featured && (
              <div
                className="absolute -bottom-5 left-4 right-4 sm:right-auto sm:w-72 bg-white/15 backdrop-blur-xl border border-white/20 rounded-2xl p-4 text-white"
                data-testid="hero-glass-card"
              >
                <p className="text-[10px] uppercase tracking-widest text-[#FFD54F] font-bold">
                  Menu Paling Dicari
                </p>
                <p className="font-heading font-bold text-lg">
                  {featured.name}
                </p>
                <p className="text-sm">
                  {rp(featured.price)}{" "}
                  <span className="text-[11px] text-[#C2DDD0]">
                    · Best Seller
                  </span>
                </p>
              </div>
            )}
            <div className="absolute -top-3 right-4 bg-[#D32F2F] text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-current" /> Best Seller
            </div>
            <div className="absolute top-10 -right-2 bg-[#FFC107] text-[#0A2418] text-xs font-bold px-3 py-1.5 rounded-full shadow-lg hidden sm:block">
              Halal ✓
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 space-y-16 w-full">
        {/* Promo banner */}
        <section
          className="bg-gradient-to-r from-[#113825] via-[#1E523A] to-[#2E7D56] rounded-3xl p-8 text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-xl"
          data-testid="promo-banner"
        >
          <div className="space-y-2">
            <span className="bg-[#F59E0B] text-black text-[11px] font-bold px-3 py-1 rounded-full uppercase tracking-wider inline-block">
              {promo ? "Promo Berjalan" : "Info"}
            </span>
            <h3
              className="font-heading font-bold text-2xl lg:text-3xl"
              data-testid="promo-banner-judul"
            >
              {promo
                ? `${promo.name}: ${promo.kind === "nominal" ? `potongan ${rp(promo.value)}` : `diskon ${promo.value}%`}${promo.minBelanja ? ` untuk pembelian minimal ${rp(promo.minBelanja)}` : ""}`
                : "Nikmati menu favorit hari ini"}
            </h3>
            <p className="text-white/80 text-sm">
              {promo
                ? `Berlaku ${String(promo.jamMulai).padStart(2, "0")}.00–${String(promo.jamSelesai).padStart(2, "0")}.00 WIB untuk pesanan online. Potongan dihitung otomatis di ringkasan pesanan.`
                : "Pantau promo terbaru kami di halaman ini."}
            </p>
          </div>
          <div className="flex flex-col gap-2.5 w-full lg:w-56 shrink-0">
            <Link to="/menu" className="btn-ghost w-full !bg-white">
              Pesan Sekarang
            </Link>
            <Link
              to="/paket"
              className="inline-flex items-center justify-center bg-black/30 hover:bg-black/40 border border-white/10 text-white font-semibold py-3 px-6 rounded-xl text-sm transition"
            >
              Lihat Menu Paket
            </Link>
          </div>
        </section>

        {/* Rekomendasi waktu */}
        <section className="space-y-6">
          <div>
            <p className="overline-b">
              Rekomendasi jam {periodInfo.label.toLowerCase()} ·{" "}
              {periodInfo.jam}
            </p>
            <h2 className="h-serif text-3xl lg:text-4xl mt-1">
              Cocok untuk Waktu Ini
            </h2>
            <p className="text-xs text-[#4B6B5B] mt-1">
              Rekomendasi berubah otomatis mengikuti jam kunjungan Anda.
            </p>
          </div>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
            data-testid="rekomendasi-grid"
          >
            {recs.map((item) => (
              <MenuCard
                key={item.id}
                item={item}
                onAdd={() => {
                  addToCart(item.id);
                  toast.success(`${item.name} masuk keranjang`);
                }}
              />
            ))}
          </div>
        </section>

        {/* Best seller */}
        <section className="space-y-6">
          <div className="flex justify-between items-end">
            <div>
              <p className="overline-b">Pilihan Pelanggan</p>
              <h2 className="h-serif text-3xl lg:text-4xl mt-1">
                Menu Favorit (Best Seller)
              </h2>
            </div>
            <Link
              to="/menu"
              className="hidden md:flex items-center text-sm font-bold text-[#14452F] hover:underline"
            >
              Lihat seluruh menu →
            </Link>
          </div>
          <div
            className="grid grid-cols-1 md:grid-cols-3 gap-6"
            data-testid="bestseller-grid"
          >
            {best.map((item) => (
              <MenuCard
                key={item.id}
                item={item}
                onAdd={() => {
                  addToCart(item.id);
                  toast.success(`${item.name} masuk keranjang`);
                }}
              />
            ))}
          </div>
        </section>

        {/* Cara memesan */}
        <section className="space-y-8">
          <div className="text-center">
            <p className="overline-b">Cara Memesan</p>
            <h2 className="h-serif text-3xl lg:text-4xl mt-1">
              Empat Langkah Mudah
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {STEPS.map((s, i) => (
              <div
                key={s.n}
                className="relative bg-white rounded-3xl border border-[#E0EBE4] p-6"
              >
                <span className="w-9 h-9 rounded-full bg-[#14452F] text-white font-bold flex items-center justify-center mb-3">
                  {s.n}
                </span>
                <p className="font-bold text-[#14452F]">{s.t}</p>
                <p className="text-xs text-[#4B6B5B] mt-1">{s.d}</p>
                {i < STEPS.length - 1 && (
                  <span className="hidden md:block absolute top-1/2 -right-3 w-6 border-t-2 border-dashed border-[#BCE4CD]" />
                )}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <a
              href={settings.gofood}
              className="card-b flex items-center justify-between hover:shadow-md transition cursor-pointer"
            >
              <span>
                <span className="font-bold text-[#14452F] block">
                  Pesan Antar
                </span>
                <span className="text-xs text-[#4B6B5B]">
                  Lewat GoFood & GrabFood
                </span>
              </span>
              <ChevronRight className="w-5 h-5 text-[#2E7D32]" />
            </a>
            <Link
              to="/reservasi"
              className="card-b flex items-center justify-between hover:shadow-md transition"
            >
              <span>
                <span className="font-bold text-[#14452F] block">
                  Reservasi Meja
                </span>
                <span className="text-xs text-[#4B6B5B]">
                  Ajukan jadwal kunjungan
                </span>
              </span>
              <ChevronRight className="w-5 h-5 text-[#2E7D32]" />
            </Link>
            <Link
              to="/paket"
              className="card-b flex items-center justify-between hover:shadow-md transition"
            >
              <span>
                <span className="font-bold text-[#14452F] block">
                  Paket Hantaran
                </span>
                <span className="text-xs text-[#4B6B5B]">
                  Untuk acara & oleh-oleh
                </span>
              </span>
              <ChevronRight className="w-5 h-5 text-[#2E7D32]" />
            </Link>
          </div>
        </section>

        {/* Banner paket */}
        <section className="bg-[#F2FBF5] rounded-3xl overflow-hidden grid lg:grid-cols-2 border border-[#CDE8D8]">
          <img
            src="/foto/paket/hantaran.jpeg"
            alt="Contoh hantaran nasi tumpeng"
            className="w-full h-64 lg:h-full object-cover"
          />
          <div className="p-8 lg:p-12 space-y-4 flex flex-col justify-center">
            <p className="overline-b">Paket Panggang & Hantaran</p>
            <h3 className="h-serif text-3xl">
              Untuk Acara Keluarga dan Oleh-oleh
            </h3>
            <p className="text-sm text-[#4B6B5B] leading-relaxed">
              Ayam, entok, dan bebek panggang kuali tradisional — tanpa santan,
              minyak, dan pengawet. Menerima pesanan aqiqah, arisan, dan
              silaturahmi.
            </p>
            <p className="font-heading font-bold text-2xl text-[#14452F]">
              Mulai {rp(85000)}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/paket" className="btn-dark">
                Lihat Paket
              </Link>
              <Link
                to="/pesan-paket"
                className="btn-red"
                data-testid="banner-paket-pesan"
              >
                Pesan Paket
              </Link>
            </div>
          </div>
        </section>

        {/* Cerita + lokasi */}
        <section className="grid lg:grid-cols-2 gap-8 items-center">
          <img
            src="/foto/resto/area-resto.jpeg"
            alt="Area Waroeng SR"
            className="rounded-3xl w-full h-72 object-cover"
          />
          <div className="space-y-4">
            <p className="overline-b">Cerita Kami</p>
            <h3 className="h-serif text-3xl">
              Dari Purwokerto Utara ke Rempoah
            </h3>
            <p className="text-sm text-[#4B6B5B] leading-relaxed">
              Berdiri sejak 2015 di Jl. KS. Tubun No. 2B, Purwokerto Utara, kini
              Waroeng SR berdiri di Jl. Raya Baturraden, Rempoah — tetap menjaga
              resep tengkleng Mbah Sum, ibu pendiri dari Yogyakarta.
            </p>
            <div className="space-y-2 text-sm text-[#142D21]">
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#2E7D32]" /> Setiap hari{" "}
                {settings.openHour}–{settings.closeHour} WIB
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#2E7D32]" /> Jl. Raya
                Baturraden, Rempoah, Banyumas
              </p>
            </div>
            <Link to="/cerita" className="btn-ghost">
              Baca Cerita Lengkap
            </Link>
          </div>
        </section>
      </div>
    </CustomerLayout>
  );
}
