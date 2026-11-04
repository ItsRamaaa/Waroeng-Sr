# Rencana Migrasi ke Backend

Saat ini semua data disimpan di localStorage browser (prefix `wsr_v2_`) lewat
`frontend/src/lib/store.tsx`. Halaman tidak pernah menyentuh localStorage langsung,
jadi migrasi cukup mengganti isi fungsi di `store.tsx` dengan pemanggilan API
memakai helper yang sudah tersedia di `frontend/src/lib/api.ts`
(`apiGet`, `apiPost`, `apiPut`, `apiPatch`, `apiDelete`, base URL `/api`).
`vite.config.ts` sudah mem-proxy `/api` ke `http://localhost:8001`.

## Pemetaan fungsi store -> endpoint usulan

| Fungsi di store.tsx        | Endpoint usulan                              | Hak akses            |
|----------------------------|----------------------------------------------|----------------------|
| login / logout             | POST /api/auth/login, POST /api/auth/logout  | publik / login       |
| menu, categories           | GET /api/menu, GET /api/categories           | publik               |
| upsertMenu / deleteMenu    | POST/PUT/DELETE /api/menu/:id                | owner, admin         |
| upsertCategory             | POST/PUT /api/categories/:id                 | owner, admin         |
| quote                      | POST /api/orders/quote                       | publik               |
| placeOrder                 | POST /api/orders                             | publik / kasir       |
| orderByToken / lookupOrder | GET /api/orders/track/:token, POST /api/orders/track | publik       |
| uploadProof                | POST /api/orders/:id/proof (multipart)       | publik (pakai token) |
| forwardToKitchen           | POST /api/orders/:id/forward                 | owner, admin, kasir, dapur |
| completeOrder              | POST /api/orders/:id/complete                | owner, admin, kasir, dapur |
| cancelOrder                | POST /api/orders/:id/cancel                  | owner, admin         |
| markPaid                   | POST /api/orders/:id/paid                    | owner, admin, kasir  |
| verifyPayment / rejectPayment | POST /api/orders/:id/verify, /reject      | owner, admin         |
| setShippingFee             | POST /api/orders/:id/shipping                | owner, admin         |
| setPickupConfirmed         | POST /api/orders/:id/pickup                  | owner, admin         |
| addReservation             | POST /api/reservations                       | publik               |
| decideReservation          | POST /api/reservations/:id/decide            | owner, admin         |
| promos, upsertPromo, deletePromo | GET/POST/PUT/DELETE /api/promos        | owner, admin         |
| stock, adjustStock, upsertStock | GET/POST/PUT /api/stock, POST /api/stock/:id/adjust | owner, admin |
| users, upsertUser, deleteUser | GET/POST/PUT/DELETE /api/users            | owner                |
| settings, saveSettings     | GET /api/settings, PUT /api/settings         | publik baca / admin ubah |
| rec, saveRec, recommend    | GET /api/recommendations?time=, PUT /api/recommendations | publik / admin |

## Hal yang WAJIB dipindah ke server saat migrasi
- Kata sandi: sekarang tersimpan polos di localStorage (hanya untuk demo). Di server wajib di-hash (bcrypt) dan login memakai sesi/cookie httpOnly.
- Nomor urut pesanan (`seq`) dan kuota paket harian harus dihitung di server agar tidak bentrok antar perangkat.
- Bukti bayar & QRIS: sekarang disimpan sebagai gambar terkompresi (data URL) di localStorage. Di server simpan sebagai file (object storage) dan simpan URL-nya saja.
- Semua validasi di `placeOrder`, `quote`, dll. diulang di server (jangan percaya data dari browser).

## Batasan versi localStorage (untuk presentasi)
- Data hanya ada di browser yang dipakai. Pesanan dari HP pelanggan tidak terlihat di laptop admin.
  Untuk demo, buka website pelanggan dan panel admin di browser yang sama (bisa tab berbeda, tersinkron otomatis).
- Kapasitas localStorage sekitar 5 MB. Data bisa dikosongkan lewat Admin > Pengaturan > Reset Data Demo.
- Pembayaran QRIS tidak terhubung ke bank; admin memverifikasi bukti secara manual (sesuai alur resto).
- Tombol WhatsApp membuka chat wa.me sungguhan dengan pesan terisi, tetapi tidak ada pengiriman otomatis.
