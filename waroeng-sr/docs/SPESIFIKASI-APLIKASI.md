# Waroeng SR & Tengkleng Djowo Mbah Sum — Spesifikasi Aplikasi

Website resto (Computing Project). Frontend React 19 + TypeScript + Vite + Tailwind v4.
Data sementara di localStorage (prefix `wsr_v2_`), sinkron antar tab. Seluruh aturan bisnis
dari "Spesifikasi Backend Waroeng SR" ada di `frontend/src/lib/store.tsx`, jadi nanti cukup
mengganti isi fungsi di file itu dengan pemanggilan API.

## Peran & akun demo (/admin/login, username atau email)
- owner / owner123 — semua modul + Pengguna
- admin / admin123 — semua modul kecuali Pengguna
- kasir / kasir123 — Pesanan (lihat, tandai lunas, teruskan ke dapur), Kasir, Dapur
- dapur / dapur123 — Dapur
Pelanggan tidak login.

## Status
- Pesanan: menunggu → diproses → selesai; hantaran kirim mulai dari konfirmasi-ongkir; dibatalkan (admin, wajib alasan). Tidak bisa mundur; semua perubahan tercatat di riwayat.
- Pembayaran: belum → verifikasi (unggah bukti QRIS) → lunas / ditolak (bisa unggah ulang).
- Reservasi: menunggu → dikonfirmasi / ditolak.

## Aturan utama
- Harga & promo dihitung ulang di `quote()`. Dipakai satu promo dengan potongan terbesar (cek tanggal, jam WIB, minimal belanja, kuota, semua/menu tertentu). Persen dibulatkan ke bawah. Promo tidak berlaku untuk paket.
- Validasi: nama 2–80, WA dinormalisasi ke 62…, catatan ≤300, qty 1–50, menu habis ditolak, jam ambil ≥ sekarang + jeda dan dalam jam buka, toggle penerimaan pesanan.
- Paket: pre-order ≥ hari ini + H-, kuota harian (paket/ekor), komposisi = jumlah ekor, opsi reservasi otomatis.
- QRIS harus lunas sebelum diteruskan ke dapur (bisa diatur di Pengaturan).
- Kasir: tunai wajib ≥ total (kembalian dihitung), langsung lunas + diproses.
- Status pelanggan: nomor pesanan + 4 digit terakhir WA, atau tautan /status/:token.
- Rekomendasi: manual (kosong → Best Seller), otomatis (penjualan slot sama 28 hari, minimal 5 porsi), gabungan.
- Stok: penyesuaian dengan alasan + riwayat; status Aman/Hampir habis/Habis.
- Laporan: harian, mingguan Senin–Minggu, bulanan; tanpa pesanan dibatalkan; pendapatan = lunas tanpa ongkir; paket dihitung terpisah; ekspor CSV.

## Rute
Pelanggan: / /menu /paket /pesan /pesan-paket /pesanan-sukses/:token /status /status/:token /reservasi /cerita /wisata /kontak
Admin: /admin/login /admin /admin/{pesanan,kasir,dapur,reservasi,menu,promo,rekomendasi,stok,laporan,pengaturan,pengguna}

## Foto
Lihat `frontend/public/foto/README.md` (folder logo, menu, resto, paket, wisata, qris).
Foto menu otomatis dibaca dari `/foto/menu/<nama-menu>.jpg`; bila belum ada, tampil placeholder.
