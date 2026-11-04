# Waroeng SR & Tengkleng Djowo Mbah Sum

Website pemesanan dan panel admin resto (Computing Project, bekerja sama dengan mitra).
React 19 + TypeScript + Vite + Tailwind. **Versi saat ini: data disimpan di localStorage browser**
(tanpa server). Rencana migrasi ke backend ada di `docs/RENCANA-BACKEND.md`.

## Menjalankan di laptop (Windows, untuk presentasi)
1. Pasang **Node.js versi LTS** dari https://nodejs.org (cukup sekali; minimal versi 20.19).
2. Ekstrak zip, lalu **klik dua kali `jalankan.bat`**.
   - Pertama kali: memasang paket (butuh internet, 1–3 menit).
   - Setelah itu browser terbuka otomatis di http://localhost:3000. Lain kali bisa tanpa internet.
3. Untuk berhenti: tutup jendela CMD (atau tekan Ctrl+C).

Cara manual lewat CMD:

    cd frontend
    npm install
    npm run dev

Panel admin: http://localhost:3000/admin/login

Tips presentasi: jalankan sekali sebelum hari-H supaya paket sudah terpasang. Buka halaman
pelanggan dan panel admin di browser yang sama (tab berbeda) agar data saling terlihat.

Build untuk hosting statis (Netlify / Vercel / GitHub Pages dengan SPA fallback):

    npm run build      (hasil di frontend/dist)

## Akun panel (/admin/login)
| Peran   | Username | Kata sandi | Akses |
|---------|----------|------------|-------|
| Pemilik | owner    | owner123   | Dashboard statistik, Laporan & histori penjualan, Pengguna |
| Admin   | admin    | admin123   | Operasional: Pesanan, Reservasi, Menu, Promo, Rekomendasi, Stok, Pengaturan |
| Kasir   | kasir    | kasir123   | Kasir (pesanan manual + cek bukti QRIS), Pesanan |
| Dapur   | dapur    | dapur123   | Antrean dapur |

Nomor pesanan (WSR-xxxx) dan kode reservasi (RSV-xxxx) dibuat acak 4 digit (5 digit bila penuh).
Pelanggan bisa cek status & membatalkan pesanan/reservasi di menu "Lacak" (/status).

## Alur demo singkat (untuk presentasi)
1. Pelanggan: Menu -> Tambah -> Keranjang -> Pesan -> isi data -> Kirim -> catat nomor WSR-xxxx.
2. Pelanggan: Lacak Pesanan -> nomor + 4 digit WA (bisa unggah bukti QRIS).
3. Admin (tab lain, browser sama): Pesanan -> Verifikasi / Tandai Lunas -> Teruskan ke Dapur.
4. Dapur: pindah ke Diproses -> Selesai. Status pelanggan ikut berubah otomatis.
5. Paket, Reservasi, Kasir manual, Promo, Stok, Laporan (ekspor CSV) bisa dicoba di panel.
Reset data: Admin > Pengaturan > Reset Data Demo.

## Struktur penting
- frontend/src/lib/store.tsx  : data & aturan bisnis (pengganti backend sementara)
- frontend/src/lib/api.ts     : helper fetch ke /api untuk migrasi backend
- frontend/src/pages/         : halaman pelanggan
- frontend/src/pages/admin/   : panel admin, kasir, dapur
- frontend/public/foto/       : SEMUA foto/gambar (lihat README di dalamnya untuk nama file)
- docs/SPESIFIKASI-APLIKASI.md: alur & aturan lengkap
- docs/RENCANA-BACKEND.md     : pemetaan fungsi -> endpoint API untuk migrasi
