import { Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { StoreProvider } from "@/lib/store";
import Home from "@/pages/Home";
import MenuPage from "@/pages/MenuPage";
import PaketPage from "@/pages/PaketPage";
import PesanPage from "@/pages/PesanPage";
import PesanPaketPage from "@/pages/PesanPaketPage";
import OrderSuccess from "@/pages/OrderSuccess";
import StatusPage from "@/pages/StatusPage";
import ReservasiPage from "@/pages/ReservasiPage";
import CeritaPage from "@/pages/CeritaPage";
import WisataPage from "@/pages/WisataPage";
import KontakPage from "@/pages/KontakPage";
import AdminLogin from "@/pages/admin/AdminLogin";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminPesanan from "@/pages/admin/AdminPesanan";
import AdminKasir from "@/pages/admin/AdminKasir";
import AdminDapur from "@/pages/admin/AdminDapur";
import AdminReservasi from "@/pages/admin/AdminReservasi";
import AdminMenu from "@/pages/admin/AdminMenu";
import AdminPromo from "@/pages/admin/AdminPromo";
import AdminRekomendasi from "@/pages/admin/AdminRekomendasi";
import AdminStok from "@/pages/admin/AdminStok";
import AdminLaporan from "@/pages/admin/AdminLaporan";
import AdminPengaturan from "@/pages/admin/AdminPengaturan";
import AdminPengguna from "@/pages/admin/AdminPengguna";

export default function App() {
  return (
    <StoreProvider>
      <Routes>
        {/* Website pelanggan */}
        <Route path="/" element={<Home />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/paket" element={<PaketPage />} />
        <Route path="/pesan" element={<PesanPage />} />
        <Route path="/pesan-paket" element={<PesanPaketPage />} />
        <Route path="/pesanan-sukses/:token" element={<OrderSuccess />} />
        <Route path="/status" element={<StatusPage />} />
        <Route path="/status/:token" element={<StatusPage />} />
        <Route path="/reservasi" element={<ReservasiPage />} />
        <Route path="/cerita" element={<CeritaPage />} />
        <Route path="/wisata" element={<WisataPage />} />
        <Route path="/kontak" element={<KontakPage />} />

        {/* Panel admin */}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="pesanan" element={<AdminPesanan />} />
          <Route path="kasir" element={<AdminKasir />} />
          <Route path="dapur" element={<AdminDapur />} />
          <Route path="reservasi" element={<AdminReservasi />} />
          <Route path="menu" element={<AdminMenu />} />
          <Route path="promo" element={<AdminPromo />} />
          <Route path="rekomendasi" element={<AdminRekomendasi />} />
          <Route path="stok" element={<AdminStok />} />
          <Route path="laporan" element={<AdminLaporan />} />
          <Route path="pengaturan" element={<AdminPengaturan />} />
          <Route path="pengguna" element={<AdminPengguna />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </StoreProvider>
  );
}
