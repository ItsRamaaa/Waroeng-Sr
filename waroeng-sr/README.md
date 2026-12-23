# Waroeng SR & Tengkleng Djowo Mbah Sum

Website restaurant and admin panel for Waroeng SR. The application uses React, TypeScript,
Vite, FastAPI, and MongoDB.

## Running locally on Windows

You need Node.js LTS, Python, MongoDB, and the project dependencies.

1. Start MongoDB.
2. Configure `backend/.env`. A local MongoDB configuration normally looks like:

   ```env
   MONGO_URL=mongodb://127.0.0.1:27017
   DB_NAME=waroeng_sr_demo
   JWT_SECRET=replace-with-a-random-secret-at-least-32-characters
   CORS_ORIGINS=http://localhost:3000
   UPLOAD_DIR=uploads
   ```

3. Install and start the backend:

   ```powershell
   cd backend
   py -m pip install -r requirements.txt
   py seed.py
   py -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
   ```

   Keep this backend terminal running.

4. In another terminal, install and start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

5. Open `http://localhost:3000`. The frontend proxies `/api` requests to the backend at port 8001.

`jalankan.bat` starts the frontend only. It does not start MongoDB or the backend.

## Demo accounts

The seed passwords are read from `backend/.env`. In the included demo `.env`, the accounts are:

| Role    | Username | Password |
| ------- | -------- | -------- |
| Owner   | owner    | owner123 |
| Admin   | admin    | admin123 |
| Cashier | kasir    | kasir123 |
| Kitchen | dapur    | dapur123 |

If the corresponding `SEED_*_PASSWORD` setting is empty, `seed.py` generates random passwords and prints them once. Panel login: `http://localhost:3000/admin/login`.

## Demo order data

To add presentation/history data to a database whose name ends in `_demo`, configure `DB_NAME`
to that database and run:

```powershell
cd backend
py demo_orders.py
```

Demo order data is not reset through Admin > Pengaturan; the project currently does not include a
customer-facing or admin “Reset Data Demo” feature.

## Main routes

Customer:

- `/`
- `/menu`
- `/paket`
- `/pesan`
- `/pesan-paket`
- `/status`
- `/reservasi`
- `/cerita`
- `/wisata`
- `/kontak`

Admin:

- `/admin/login`
- `/admin`
- `/admin/{pesanan,kasir,dapur,reservasi,menu,promo,rekomendasi,stok,laporan,pengaturan,pengguna}`

## Important folders

- `frontend/src/pages/` - customer and admin pages
- `frontend/src/components/` - shared components
- `frontend/src/lib/store.tsx` - frontend API/store integration
- `frontend/public/foto/` - logo, menu, restaurant, package, and QRIS images
- `backend/app/` - FastAPI application
- `backend/seed.py` - seed database setup
- `backend/demo_orders.py` - optional demo history loader
- `docs/SPESIFIKASI-APLIKASI.md` - application specification
