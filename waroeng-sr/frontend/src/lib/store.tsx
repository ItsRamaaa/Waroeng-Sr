import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { apiGet, apiPost, ApiError } from './api';
import { beginSession, endSession } from './session';

// ======================================================================
// Lapisan data Waroeng SR (sementara memakai localStorage).
// Semua aturan bisnis mengikuti dokumen Spesifikasi Backend, sehingga
// nanti cukup mengganti isi fungsi di file ini dengan pemanggilan API.
// ======================================================================

// ---------- Tipe data ----------
export type Role = 'owner' | 'admin' | 'kasir' | 'dapur';
export type RecTime = 'pagi' | 'siang' | 'sore' | 'malam';
export type OrderType = 'bawa-pulang' | 'makan-tempat' | 'paket-tempat' | 'paket-hantaran';
export type PayMethod = 'kasir' | 'qris' | 'tunai';
export type PayStatus = 'belum' | 'verifikasi' | 'lunas' | 'ditolak';
export type OrderStatus = 'menunggu' | 'konfirmasi-ongkir' | 'diproses' | 'selesai' | 'dibatalkan';
export type RecMode = 'manual' | 'otomatis' | 'gabungan';

export interface User { id: string; name: string; username: string; email: string; password: string; role: Role; active: boolean }
export interface Category { id: string; name: string; active: boolean }
export interface MenuItem {
  id: string; name: string; category: string; desc: string; price: number;
  bestSeller: boolean; available: boolean; recTimes: RecTime[]; photo?: string;
}
export interface Promo {
  id: string; name: string; kind: 'nominal' | 'persen'; value: number; active: boolean;
  minBelanja: number; jamMulai: number; jamSelesai: number; tglMulai: string; tglSelesai: string;
  appliesTo: 'all' | 'items'; itemIds: string[]; quota: number | null; used: number; createdAt: string;
}
export interface OrderItem { menuId: string; name: string; price: number; qty: number }
export interface StatusLog { at: string; from: OrderStatus | null; to: OrderStatus; by: string; note?: string }
export interface Order {
  id: string; number: number; token: string; source: 'website' | 'kasir'; type: OrderType;
  items: OrderItem[]; subtotal: number; discount: number; shippingFee: number | null; total: number; promoId?: string;
  payment: PayMethod; payStatus: PayStatus; status: OrderStatus;
  name: string; phone: string; note: string; pickupTime: string; pickupConfirmed?: string;
  people?: number; tableNo?: string; packageDesc?: string; packageUnits?: number; date?: string;
  courier?: string; address?: string; proof?: string; rejectReason?: string; cancelReason?: string;
  cashReceived?: number; change?: number; reservationId?: string;
  createdAt: string; completedAt?: string; logs: StatusLog[];
}
export interface Reservation {
  id: string; code: string; name: string; phone: string; date: string; time: string; people: number; note: string;
  status: 'menunggu' | 'dikonfirmasi' | 'ditolak' | 'dibatalkan'; fromPaket?: boolean; orderId?: string; rejectReason?: string; createdAt: string;
}
export interface StockItem { id: string; name: string; unit: string; stock: number; min: number }
export interface StockLog { id: string; stockId: string; change: number; after: number; reason: string; by: string; at: string }
export type RecRules = Record<RecTime, string[]>;
export interface Settings {
  qris: string; acceptTakeaway: boolean; acceptDinein: boolean; acceptDelivery: boolean;
  minDelay: number; paketQuota: number; preOrderDays: number; gofood: string; grabfood: string;
  openHour: string; closeHour: string; wa: string; maxGuests: number; holdMinutes: number; requirePaidQris: boolean;
}
export interface CartItem { menuId: string; qty: number }
export interface Quote { subtotal: number; discount: number; promo: Promo | null; total: number }

// ---------- Konstanta & label ----------
export const RECTIMES: { id: RecTime; label: string; jam: string }[] = [
  { id: 'pagi', label: 'Pagi', jam: '09.00–11.00' },
  { id: 'siang', label: 'Siang', jam: '11.00–14.00' },
  { id: 'sore', label: 'Sore', jam: '14.00–17.00' },
  { id: 'malam', label: 'Malam', jam: '17.00–tutup' },
];
export const TYPE_LABEL: Record<OrderType, string> = {
  'bawa-pulang': 'Bawa Pulang', 'makan-tempat': 'Makan di Tempat',
  'paket-tempat': 'Paket Makan di Tempat', 'paket-hantaran': 'Paket Hantaran',
};
export const STATUS_LABEL: Record<OrderStatus, string> = {
  'menunggu': 'Menunggu', 'konfirmasi-ongkir': 'Konfirmasi Ongkir', 'diproses': 'Diproses',
  'selesai': 'Selesai', 'dibatalkan': 'Dibatalkan',
};
export const PAY_LABEL: Record<PayStatus, string> = {
  'belum': 'Belum bayar', 'verifikasi': 'Menunggu verifikasi', 'lunas': 'Lunas', 'ditolak': 'Bukti ditolak',
};
export const METHOD_LABEL: Record<PayMethod, string> = { kasir: 'Bayar di kasir', qris: 'QRIS', tunai: 'Tunai' };
export const ROLE_LABEL: Record<Role, string> = { owner: 'Pemilik', admin: 'Admin', kasir: 'Kasir', dapur: 'Dapur' };
export const PACKAGE_PRICES = {
  tempat: { ons: 125000, kg: 150000 },
  hantaran: { ons: [85000, 160000, 225000], kg: [115000, 220000, 315000] },
};

// ---------- Hak akses per peran ----------
export type Perm =
  | 'dashboard' | 'pesanan' | 'pesanan.kelola' | 'bayar' | 'proses' | 'kasir' | 'dapur' | 'reservasi' | 'menu'
  | 'promo' | 'rekomendasi' | 'stok' | 'laporan' | 'pengaturan' | 'pengguna';
// Pemilik: statistik saja. Admin: operasional. Kasir: pembayaran & pesanan manual. Dapur: antrean masak.
const PERMS: Record<Perm, Role[]> = {
  dashboard: ['owner', 'admin'],
  pesanan: ['admin', 'kasir'],
  'pesanan.kelola': ['admin'],
  bayar: ['admin', 'kasir'],
  proses: ['admin', 'kasir', 'dapur'],
  kasir: ['kasir'],
  dapur: ['dapur'],
  reservasi: ['admin'],
  menu: ['admin'],
  promo: ['admin'],
  rekomendasi: ['admin'],
  stok: ['admin'],
  laporan: ['owner'],
  pengaturan: ['admin'],
  pengguna: ['owner'],
};
export const hasPerm = (role: Role, p: Perm) => PERMS[p].includes(role);

// ---------- Helper umum (waktu WIB, format, validasi) ----------
const WIB_OFFSET = 7 * 3600000;
const wib = (t = Date.now()) => new Date(t + WIB_OFFSET);
export const wibHour = () => wib().getUTCHours();
export const wibMinutes = () => { const d = wib(); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
export const wibToday = () => wib().toISOString().slice(0, 10);
export const wibDateOf = (iso: string) => wib(new Date(iso).getTime()).toISOString().slice(0, 10);
export const wibHourOf = (iso: string) => wib(new Date(iso).getTime()).getUTCHours();
export const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const toMin = (t: string) => { const [h, m] = t.replace('.', ':').split(':').map(Number); return h * 60 + (m || 0); };
export const slotOfHour = (h: number): RecTime => (h < 11 ? 'pagi' : h < 14 ? 'siang' : h < 17 ? 'sore' : 'malam');
export const periodNow = () => slotOfHour(wibHour());
export const rp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
export const orderNo = (o: Pick<Order, 'number'>) => `WSR-${o.number}`;
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const menuPhoto = (m: MenuItem) => m.photo || `/foto/menu/${slugify(m.name)}.jpg`;
export const normalizePhone = (p: string) => {
  let d = p.replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return /^62\d{8,13}$/.test(d) ? d : null;
};
export const stockStatus = (s: StockItem) => (s.stock <= 0 ? 'Habis' : s.stock <= s.min ? 'Hampir habis' : 'Aman');
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const token = () => Array.from({ length: 16 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
// Nomor acak 4 digit (1000–9999) yang belum dipakai; bila penuh pakai 5 digit
const randomNo = (taken: Set<number>) => {
  for (let i = 0; i < 300; i++) { const n = 1000 + Math.floor(Math.random() * 9000); if (!taken.has(n)) return n; }
  let n: number;
  do { n = 10000 + Math.floor(Math.random() * 90000); } while (taken.has(n));
  return n;
};
export const RES_STATUS_LABEL: Record<Reservation['status'], string> = { menunggu: 'Menunggu konfirmasi', dikonfirmasi: 'Dikonfirmasi', ditolak: 'Ditolak', dibatalkan: 'Dibatalkan' };

// ---------- Data awal ----------
const SEED_USERS: User[] = [
  { id: 'u1', name: 'Pemilik', username: 'owner', email: 'owner@waroengsr.id', password: 'owner123', role: 'owner', active: true },
  { id: 'u2', name: 'Admin', username: 'admin', email: 'admin@waroengsr.id', password: 'admin123', role: 'admin', active: true },
  { id: 'u3', name: 'Kasir', username: 'kasir', email: 'kasir@waroengsr.id', password: 'kasir123', role: 'kasir', active: true },
  { id: 'u4', name: 'Dapur', username: 'dapur', email: 'dapur@waroengsr.id', password: 'dapur123', role: 'dapur', active: true },
];
const SEED_CATEGORIES: Category[] = [
  'Kambing dan Kelinci', 'Bakmi Asli Jogja', 'Oseng-oseng', 'Ikan', 'Ayam dan Bebek', 'Kopi dan Aneka Minuman', 'Cemilan',
].map((name, i) => ({ id: 'c' + (i + 1), name, active: true }));
const m = (id: string, name: string, category: string, desc: string, price: number, recTimes: RecTime[], bestSeller = false): MenuItem =>
  ({ id, name, category, desc, price, recTimes, bestSeller, available: true });
const SEED_MENU: MenuItem[] = [
  m('m1', 'Tengkleng Kambing', 'Kambing dan Kelinci', 'Khas Jogja, bumbu rempah tanpa santan', 40000, ['siang'], true),
  m('m2', 'Tongseng Kambing', 'Kambing dan Kelinci', 'Olahan kambing berkuah gurih', 30000, ['siang', 'malam'], true),
  m('m3', 'Gulai / Sop Ikan Patin', 'Ikan', 'Kuah hangat, patin segar', 15000, ['siang'], true),
  m('m4', 'Nasi Goreng Kambing', 'Kambing dan Kelinci', 'Nasi goreng khas waroeng', 25000, ['malam']),
  m('m5', 'Sate Kelinci', 'Kambing dan Kelinci', 'Sate kelinci bumbu kecap', 25000, ['malam']),
  m('m6', 'Bakmi Godhog Jogja', 'Bakmi Asli Jogja', 'Bakmi rebus kuah kaldu ayam kampung', 20000, ['pagi', 'malam']),
  m('m7', 'Bakmi Goreng Jogja', 'Bakmi Asli Jogja', 'Bakmi goreng arang khas Jogja', 20000, ['pagi']),
  m('m8', 'Oseng Mercon', 'Oseng-oseng', 'Pedas menggigit khas Jogja', 25000, ['sore']),
  m('m9', 'Oseng Kikil', 'Oseng-oseng', 'Kikil empuk bumbu pedas manis', 20000, ['siang']),
  m('m10', 'Ayam Goreng Kampung', 'Ayam dan Bebek', 'Ayam kampung kremes renyah', 22000, ['sore']),
  m('m11', 'Bebek Goreng', 'Ayam dan Bebek', 'Bebek goreng, sambal korek', 35000, ['malam']),
  m('m12', 'Es Teh Manis', 'Kopi dan Aneka Minuman', 'Segar', 5000, ['siang']),
  m('m13', 'Kopi Tubruk', 'Kopi dan Aneka Minuman', 'Kopi hitam pekat', 6000, ['pagi', 'sore']),
  m('m14', 'Wedang Tape Ketan', 'Kopi dan Aneka Minuman', 'Hangat, manis legit', 10000, ['malam']),
  m('m15', 'Tempe Mendoan', 'Cemilan', 'Mendoan hangat sambal kecap', 10000, ['sore', 'pagi']),
  m('m16', 'Pisang Goreng', 'Cemilan', 'Pisang kepok goreng renyah', 10000, ['sore']),
];
const SEED_PROMOS: Promo[] = [
  { id: 'p1', name: 'Promo Makan Siang', kind: 'nominal', value: 5000, active: true, minBelanja: 50000, jamMulai: 11, jamSelesai: 14, tglMulai: '', tglSelesai: '', appliesTo: 'all', itemIds: [], quota: null, used: 0, createdAt: '2025-01-01T00:00:00Z' },
  { id: 'p2', name: 'Diskon Kopi Sore', kind: 'persen', value: 10, active: true, minBelanja: 0, jamMulai: 14, jamSelesai: 17, tglMulai: '2026-12-01', tglSelesai: '2026-12-31', appliesTo: 'items', itemIds: ['m13'], quota: 100, used: 0, createdAt: '2025-01-02T00:00:00Z' },
  { id: 'p3', name: 'Paket Hemat Keluarga', kind: 'nominal', value: 10000, active: false, minBelanja: 150000, jamMulai: 9, jamSelesai: 20, tglMulai: '', tglSelesai: '', appliesTo: 'all', itemIds: [], quota: null, used: 0, createdAt: '2025-01-03T00:00:00Z' },
];
const SEED_STOCK: StockItem[] = [
  { id: 's1', name: 'Daging Kambing', unit: 'kg', stock: 12, min: 5 },
  { id: 's2', name: 'Ikan Patin', unit: 'kg', stock: 3, min: 5 },
  { id: 's3', name: 'Gula Aren', unit: 'kg', stock: 8, min: 3 },
  { id: 's4', name: 'Biji Kopi', unit: 'kg', stock: 0, min: 2 },
];
const SEED_SETTINGS: Settings = {
  qris: '/foto/qris/qris.jpeg', acceptTakeaway: true, acceptDinein: true, acceptDelivery: true,
  minDelay: 30, paketQuota: 10, preOrderDays: 1, gofood: 'https://gofood.co.id', grabfood: 'https://food.grab.com',
  openHour: '09.00', closeHour: '20.00', wa: '6281229201970', maxGuests: 30, holdMinutes: 30, requirePaidQris: true,
};
const SEED_RECS: RecRules = {
  pagi: ['m6', 'm7', 'm13', 'm15'],
  siang: ['m1', 'm2', 'm3', 'm12'],
  sore: ['m8', 'm10', 'm15', 'm16'],
  malam: ['m11', 'm5', 'm4', 'm14'],
};

// ---------- Penyimpanan localStorage (sinkron antar tab) ----------
const KEY = (k: string) => `wsr_v2_${k}`;
function usePersistent<T>(key: string, initial: T) {
  const k = KEY(key);
  const [v, setV] = useState<T>(() => {
    try { const raw = localStorage.getItem(k); if (raw) return JSON.parse(raw) as T; } catch { /* data rusak, pakai awal */ }
    return initial;
  });
  useEffect(() => {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch { toast.error('Penyimpanan browser penuh. Kosongkan lewat Admin > Pengaturan > Reset Data Demo.'); }
  }, [k, v]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === k && e.newValue) setV(JSON.parse(e.newValue) as T); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [k]);
  return [v, setV] as const;
}
// Data publik dari server (Tahap 2): dimuat sekali saat halaman dibuka.
// Setter tetap ada agar halaman admin lama masih jalan, tetapi perubahannya hanya
// hidup di memori sampai halaman admin disambungkan ke API (Tahap 5).
const LOAD_ERROR = 'Data dari server gagal dimuat. Pastikan backend berjalan, lalu muat ulang halaman.';
function useServerState<T>(path: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    apiGet<T>(path)
      .then((d) => { if (alive) setV(d); })
      .catch(() => { if (alive) toast.error(LOAD_ERROR, { id: 'public-load' }); })
      .finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, [path]);
  return [v, setV, ready] as const;
}
const NO_CATEGORIES: Category[] = [];
const NO_MENU: MenuItem[] = [];
const NO_PROMOS: Promo[] = [];

const ALL_KEYS = ['users', 'categories', 'menu', 'cart', 'orders', 'reservations', 'promos', 'stock', 'stocklogs', 'settings', 'session', 'seq', 'rec'];

// ---------- Masukan pembuatan pesanan ----------
export interface PackageInput { desc: string; price: number; units: number; date: string; time: string; courier?: string; address?: string; reserve?: boolean; people?: number }
export interface PlaceOrderInput {
  type: OrderType; payment: PayMethod; name: string; phone: string;
  items?: CartItem[]; pickupAsap?: boolean; pickupTime?: string; people?: number; tableNo?: string;
  note?: string; proof?: string; pkg?: PackageInput; source?: 'website' | 'kasir'; cashReceived?: number;
}
type Result<T = true> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

type ServerUser = { id: string; name: string; role: Role };
const toSession = (u: ServerUser) => ({ userId: u.id, role: u.role, name: u.name });

function useStoreValue() {
  const [users, setUsers] = usePersistent<User[]>('users', SEED_USERS);
  const [categories, setCategories, categoriesReady] = useServerState<Category[]>('/categories', NO_CATEGORIES);
  const [menu, setMenu, menuReady] = useServerState<MenuItem[]>('/menu', NO_MENU);
  const [cart, setCart] = usePersistent<CartItem[]>('cart', []);
  const [orders, setOrders] = usePersistent<Order[]>('orders', []);
  const [reservations, setReservations] = usePersistent<Reservation[]>('reservations', []);
  const [promos, setPromos] = useServerState<Promo[]>('/promos', NO_PROMOS);
  const [stock, setStock] = usePersistent<StockItem[]>('stock', SEED_STOCK);
  const [stockLogs, setStockLogs] = usePersistent<StockLog[]>('stocklogs', []);
  const [settings, setSettings, settingsReady] = useServerState<Settings>('/settings', SEED_SETTINGS);
  // The login lives in an httpOnly cookie, so ask the server who we are.
  const [session, setSession] = useState<{ userId: string; role: Role; name: string } | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    apiGet<{ user: ServerUser }>('/auth/me')
      .then((r) => setSession(toSession(r.user)))
      .catch(() => { /* not logged in */ })
      .finally(() => setSessionReady(true));
  }, []);
  const [rec, setRec] = usePersistent<{ mode: RecMode; count: number; hide: boolean; rules: RecRules }>('rec', { mode: 'manual', count: 4, hide: true, rules: SEED_RECS });
  const newOrderNo = () => randomNo(new Set(orders.map((o) => o.number)));
  const newResCode = () => 'RSV-' + randomNo(new Set(reservations.map((r) => Number(r.code.replace(/\D/g, '')))));

  const now = () => new Date().toISOString();
  const actor = session?.name ?? 'Pelanggan';
  const can = (p: Perm) => !!session && hasPerm(session.role, p);
  const menuById = (id: string) => menu.find((x) => x.id === id);
  const openMin = toMin(settings.openHour);
  const closeMin = toMin(settings.closeHour);
  const inOpenHours = (t: string) => toMin(t) >= openMin && toMin(t) <= closeMin;

  // ===== Keranjang =====
  const addToCart = (menuId: string, qty = 1) =>
    setCart((c) => (c.some((i) => i.menuId === menuId)
      ? c.map((i) => (i.menuId === menuId ? { ...i, qty: Math.min(50, i.qty + qty) } : i))
      : [...c, { menuId, qty }]));
  const setCartQty = (menuId: string, qty: number) =>
    setCart((c) => (qty <= 0 ? c.filter((i) => i.menuId !== menuId) : c.map((i) => (i.menuId === menuId ? { ...i, qty: Math.min(50, qty) } : i))));
  const clearCart = () => setCart([]);
  const cartItems = cart
    .map((ci) => ({ item: menuById(ci.menuId), qty: ci.qty }))
    .filter((x): x is { item: MenuItem; qty: number } => Boolean(x.item));
  const cartCount = cart.reduce((a, i) => a + i.qty, 0);

  // ===== Alur: hitung harga & promo (setara POST /orders/quote) =====
  const promoValidNow = (p: Promo) => {
    const h = wibHour(); const today = wibToday();
    return p.active && (!p.tglMulai || today >= p.tglMulai) && (!p.tglSelesai || today <= p.tglSelesai)
      && h >= p.jamMulai && h < p.jamSelesai && (p.quota === null || p.used < p.quota);
  };
  const quote = (items: CartItem[]): Quote => {
    const lines = items.map((i) => ({ m: menuById(i.menuId), qty: i.qty })).filter((l): l is { m: MenuItem; qty: number } => Boolean(l.m));
    const subtotal = lines.reduce((a, l) => a + l.m.price * l.qty, 0);
    let best: { promo: Promo; discount: number } | null = null;
    for (const p of promos) {
      if (!promoValidNow(p) || subtotal < p.minBelanja) continue;
      const base = p.appliesTo === 'all' ? subtotal : lines.filter((l) => p.itemIds.includes(l.m.id)).reduce((a, l) => a + l.m.price * l.qty, 0);
      if (base <= 0) continue;
      const discount = Math.min(p.kind === 'nominal' ? p.value : Math.floor((base * p.value) / 100), base);
      if (!best || discount > best.discount || (discount === best.discount && p.createdAt < best.promo.createdAt)) best = { promo: p, discount };
    }
    const discount = best?.discount ?? 0;
    return { subtotal, discount, promo: best?.promo ?? null, total: subtotal - discount };
  };
  // Total keranjang dihitung server (POST /orders/quote). Hitungan lokal hanya dipakai
  // sementara menunggu jawaban server atau bila server tidak bisa dihubungi.
  const cartKey = JSON.stringify(cart);
  const [serverQuote, setServerQuote] = useState<{ key: string; q: Quote } | null>(null);
  const [quoteTick, setQuoteTick] = useState(0);
  useEffect(() => {
    if (!cart.length) return;
    const id = setInterval(() => setQuoteTick((n) => n + 1), 60000); // jam promo bisa berganti
    return () => clearInterval(id);
  }, [cart.length]);
  useEffect(() => {
    if (!cart.length) return;
    let alive = true;
    const key = JSON.stringify(cart);
    apiPost<Quote>('/orders/quote', { items: cart })
      .then((q) => { if (alive) setServerQuote({ key, q }); })
      .catch(() => { /* pakai hitungan lokal */ });
    return () => { alive = false; };
  }, [cart, quoteTick]);
  const cartQuote: Quote = serverQuote?.key === cartKey ? serverQuote.q : quote(cart);
  const bannerPromos = promos.filter((p) => p.active && (!p.tglSelesai || wibToday() <= p.tglSelesai) && (!p.tglMulai || wibToday() >= p.tglMulai) && (p.quota === null || p.used < p.quota));

  // ===== Alur: rekomendasi menu per waktu (dihitung server: GET /recommendations) =====
  const [recServer, setRecServer] = useState<Partial<Record<RecTime, MenuItem[]>>>({});
  useEffect(() => {
    let alive = true;
    RECTIMES.forEach(({ id }) => {
      apiGet<{ items: MenuItem[] }>(`/recommendations?time=${id}`)
        .then((r) => { if (alive) setRecServer((prev) => ({ ...prev, [id]: r.items })); })
        .catch(() => { if (alive) toast.error(LOAD_ERROR, { id: 'public-load' }); });
    });
    return () => { alive = false; };
  }, []);
  const recommend = (t: RecTime): MenuItem[] => recServer[t] ?? [];
  const publicReady = menuReady && categoriesReady && settingsReady;

  // ===== Alur: membuat pesanan (website & kasir) =====
  const placeOrder = (o: PlaceOrderInput): Result<Order> => {
    const src = o.source ?? 'website';
    const isPkg = o.type === 'paket-tempat' || o.type === 'paket-hantaran';
    const name = o.name.trim();
    let phone = '-';
    if (src === 'website') {
      if (name.length < 2 || name.length > 80) return fail('Nama harus 2 sampai 80 karakter.');
      const np = normalizePhone(o.phone);
      if (!np) return fail('Nomor WhatsApp tidak valid (contoh: 081234567890).');
      phone = np;
      if (o.type === 'bawa-pulang' && !settings.acceptTakeaway) return fail('Pesanan bawa pulang sedang tidak diterima.');
      if ((o.type === 'makan-tempat' || o.type === 'paket-tempat') && !settings.acceptDinein) return fail('Pesanan makan di tempat sedang tidak diterima.');
      if (o.type === 'paket-hantaran' && o.pkg?.courier && !settings.acceptDelivery) return fail('Pengiriman paket sedang tidak diterima.');
    }
    if ((o.note ?? '').length > 300) return fail('Catatan maksimal 300 karakter.');

    let items: OrderItem[];
    let q: Quote;
    let pickupTime: string;
    if (!isPkg) {
      const list = o.items ?? [];
      if (!list.length) return fail('Pesanan harus berisi minimal satu menu.');
      if (list.some((i) => i.qty < 1 || i.qty > 50)) return fail('Jumlah tiap menu harus 1 sampai 50.');
      const bad = list.map((i) => menuById(i.menuId)).filter((x) => !x || !x.available).map((x) => x?.name ?? 'menu tidak dikenal');
      if (bad.length) return fail('Menu sedang habis: ' + bad.join(', '));
      items = list.map((i) => { const x = menuById(i.menuId)!; return { menuId: x.id, name: x.name, price: x.price, qty: i.qty }; });
      q = quote(list);
      if (src === 'kasir') pickupTime = 'Langsung';
      else if (o.type === 'bawa-pulang') {
        if (o.pickupAsap !== false) pickupTime = `Secepatnya (± ${settings.minDelay} menit)`;
        else {
          if (!o.pickupTime) return fail('Pilih jam ambil.');
          if (toMin(o.pickupTime) < wibMinutes() + settings.minDelay) return fail(`Jam ambil minimal ${settings.minDelay} menit dari sekarang.`);
          if (!inOpenHours(o.pickupTime)) return fail(`Jam ambil harus dalam jam buka ${settings.openHour}–${settings.closeHour}.`);
          pickupTime = o.pickupTime;
        }
      } else {
        if (!o.pickupTime) return fail('Isi jam kedatangan.');
        if (toMin(o.pickupTime) < wibMinutes()) return fail('Jam kedatangan tidak boleh lebih awal dari jam sekarang.');
        if (!inOpenHours(o.pickupTime)) return fail(`Jam kedatangan harus dalam jam buka ${settings.openHour}–${settings.closeHour}.`);
        if (!o.people || o.people < 1) return fail('Isi jumlah orang.');
        pickupTime = o.pickupTime;
      }
    } else {
      const p = o.pkg;
      if (!p) return fail('Data paket belum lengkap.');
      const minDate = addDays(wibToday(), settings.preOrderDays);
      if (!p.date || p.date < minDate) return fail(`Pre-order paling cepat untuk tanggal ${minDate}.`);
      if (!p.time) return fail('Isi jam.');
      if (!inOpenHours(p.time)) return fail(`Jam harus dalam jam buka ${settings.openHour}–${settings.closeHour}.`);
      const used = orders.filter((x) => x.date === p.date && x.status !== 'dibatalkan').reduce((a, x) => a + (x.packageUnits ?? 0), 0);
      if (used + p.units > settings.paketQuota) return fail(`Kuota paket tanggal ${p.date} tersisa ${Math.max(0, settings.paketQuota - used)}.`);
      if (p.courier && !p.address?.trim()) return fail('Isi alamat lengkap pengiriman.');
      items = [{ menuId: o.type, name: p.desc, price: p.price, qty: 1 }];
      q = { subtotal: p.price, discount: 0, promo: null, total: p.price };
      pickupTime = p.time;
    }

    let payStatus: PayStatus = 'belum';
    let change: number | undefined;
    if (src === 'kasir') {
      if (o.payment === 'tunai') {
        if ((o.cashReceived ?? 0) < q.total) return fail('Uang diterima kurang dari total.');
        change = (o.cashReceived ?? 0) - q.total;
      }
      payStatus = 'lunas';
    } else if (o.payment === 'qris' && o.proof) payStatus = 'verifikasi';

    const status: OrderStatus = src === 'kasir' ? 'diproses' : o.type === 'paket-hantaran' && o.pkg?.courier ? 'konfirmasi-ongkir' : 'menunggu';
    if (src === 'website' && o.payment === 'qris' && !o.proof && status !== 'konfirmasi-ongkir') return fail('Unggah bukti bayar QRIS terlebih dahulu sebelum mengirim pesanan.');
    const order: Order = {
      id: uid(), number: newOrderNo(), token: token(), source: src, type: o.type, items,
      subtotal: q.subtotal, discount: q.discount, shippingFee: null, total: q.total, promoId: q.promo?.id,
      payment: o.payment, payStatus, status, name: name || 'Tamu', phone, note: o.note ?? '', pickupTime,
      people: o.pkg?.people ?? o.people, tableNo: o.tableNo || undefined, packageDesc: o.pkg?.desc, packageUnits: o.pkg?.units,
      date: o.pkg?.date, courier: o.pkg?.courier, address: o.pkg?.address, proof: o.proof,
      cashReceived: o.cashReceived, change, createdAt: now(), logs: [{ at: now(), from: null, to: status, by: src === 'kasir' ? actor : 'Pelanggan' }],
    };
    if (o.type === 'paket-tempat' && o.pkg?.reserve) {
      const r: Reservation = {
        id: uid(), code: newResCode(), name: order.name, phone, date: o.pkg.date, time: o.pkg.time,
        people: o.pkg.people ?? 4, note: o.pkg.desc, status: 'menunggu', fromPaket: true, orderId: order.id, createdAt: now(),
      };
      order.reservationId = r.id;
      setReservations((prev) => [r, ...prev]);
    }
    if (q.promo) setPromos((prev) => prev.map((p) => (p.id === q.promo!.id ? { ...p, used: p.used + 1 } : p)));
    setOrders((prev) => [order, ...prev]);
    if (src === 'website' && !isPkg) clearCart();
    return { ok: true, data: order };
  };

  // ===== Alur: status & pembayaran pesanan (panel admin, kasir, dapur) =====
  const patchOrder = (id: string, patch: Partial<Order>, to?: OrderStatus, note?: string) =>
    setOrders((prev) => prev.map((x) => (x.id !== id ? x : {
      ...x, ...patch, ...(to ? { status: to } : {}),
      logs: to ? [...x.logs, { at: now(), from: x.status, to, by: actor, note }] : x.logs,
    })));
  const withOrder = (id: string, perm: Perm, fn: (o: Order) => string | null): Result => {
    if (!can(perm)) return fail('Anda tidak punya hak untuk aksi ini.');
    const o = orders.find((x) => x.id === id);
    if (!o) return fail('Pesanan tidak ditemukan.');
    const err = fn(o);
    return err ? fail(err) : { ok: true, data: true };
  };

  const forwardToKitchen = (id: string) => withOrder(id, 'proses', (o) => {
    if (o.status !== 'menunggu') return 'Hanya pesanan berstatus Menunggu yang bisa diteruskan ke dapur.';
    if (o.payment === 'qris' && settings.requirePaidQris && o.payStatus !== 'lunas') return 'Pesanan QRIS harus lunas sebelum diteruskan ke dapur.';
    patchOrder(id, {}, 'diproses');
    return null;
  });
  const completeOrder = (id: string) => withOrder(id, 'proses', (o) => {
    if (o.status !== 'diproses') return 'Hanya pesanan yang sedang diproses yang bisa diselesaikan.';
    patchOrder(id, { completedAt: now() }, 'selesai');
    return null;
  });
  const cancelOrder = (id: string, reason: string) => withOrder(id, 'pesanan.kelola', (o) => {
    if (!['menunggu', 'konfirmasi-ongkir', 'diproses'].includes(o.status)) return 'Pesanan ini tidak bisa dibatalkan.';
    if (!reason.trim()) return 'Alasan pembatalan wajib diisi.';
    if (o.promoId) setPromos((prev) => prev.map((p) => (p.id === o.promoId ? { ...p, used: Math.max(0, p.used - 1) } : p)));
    if (o.reservationId) setReservations((prev) => prev.map((r) => (r.id === o.reservationId && r.status !== 'ditolak' ? { ...r, status: 'ditolak', rejectReason: 'Pesanan paket dibatalkan' } : r)));
    patchOrder(id, { cancelReason: reason.trim() }, 'dibatalkan', reason.trim());
    return null;
  });
  const markPaid = (id: string) => withOrder(id, 'bayar', (o) => {
    if (o.payStatus === 'lunas') return 'Pesanan sudah lunas.';
    if (o.status === 'dibatalkan') return 'Pesanan sudah dibatalkan.';
    if (o.status === 'konfirmasi-ongkir') return 'Isi ongkir dulu sebelum menandai lunas.';
    patchOrder(id, { payStatus: 'lunas' });
    return null;
  });
  const verifyPayment = (id: string) => withOrder(id, 'bayar', (o) => {
    if (o.payStatus !== 'verifikasi') return 'Tidak ada bukti bayar yang menunggu verifikasi.';
    patchOrder(id, { payStatus: 'lunas', rejectReason: undefined });
    return null;
  });
  const rejectPayment = (id: string, reason: string) => withOrder(id, 'bayar', (o) => {
    if (o.payStatus !== 'verifikasi') return 'Tidak ada bukti bayar yang menunggu verifikasi.';
    if (!reason.trim()) return 'Alasan penolakan wajib diisi.';
    patchOrder(id, { payStatus: 'ditolak', rejectReason: reason.trim() });
    return null;
  });
  const setShippingFee = (id: string, fee: number) => withOrder(id, 'pesanan.kelola', (o) => {
    if (o.status !== 'konfirmasi-ongkir') return 'Ongkir hanya untuk paket hantaran yang dikirim.';
    if (!(fee >= 0)) return 'Ongkir tidak valid.';
    patchOrder(id, { shippingFee: fee, total: o.subtotal - o.discount + fee }, 'menunggu', `Ongkir ${rp(fee)}`);
    return null;
  });
  const setPickupConfirmed = (id: string, time: string) => withOrder(id, 'pesanan.kelola', () => {
    if (!time.trim()) return 'Jam tidak boleh kosong.';
    patchOrder(id, { pickupConfirmed: time.trim() });
    return null;
  });

  // ===== Alur: pelanggan cek status & unggah bukti bayar =====
  const lookupOrder = (no: string, phone: string) => {
    const n = parseInt(no.replace(/\D/g, ''), 10);
    const last4 = phone.replace(/\D/g, '').slice(-4);
    return orders.find((o) => o.number === n && last4.length === 4 && o.phone.endsWith(last4)) ?? null;
  };
  const orderByToken = (t: string) => orders.find((o) => o.token === t) ?? null;
  // Pelanggan membatalkan sendiri: hanya sebelum diproses dan belum membayar
  const customerCancel = (id: string, reason: string): Result => {
    const o = orders.find((x) => x.id === id);
    if (!o) return fail('Pesanan tidak ditemukan.');
    if (o.status !== 'menunggu' && o.status !== 'konfirmasi-ongkir') return fail('Pesanan sudah diproses dapur, hubungi resto lewat WhatsApp.');
    if (o.payStatus === 'lunas' || o.payStatus === 'verifikasi') return fail('Pesanan sudah dibayar. Ajukan pembatalan & pengembalian dana lewat WhatsApp.');
    const note = 'Dibatalkan pelanggan' + (reason.trim() ? `: ${reason.trim()}` : '');
    if (o.promoId) setPromos((prev) => prev.map((p) => (p.id === o.promoId ? { ...p, used: Math.max(0, p.used - 1) } : p)));
    if (o.reservationId) setReservations((prev) => prev.map((r) => (r.id === o.reservationId ? { ...r, status: 'dibatalkan' } : r)));
    setOrders((prev) => prev.map((x) => (x.id !== id ? x : { ...x, status: 'dibatalkan', cancelReason: note, logs: [...x.logs, { at: now(), from: x.status, to: 'dibatalkan', by: 'Pelanggan', note }] })));
    return { ok: true, data: true };
  };
  const uploadProof = (id: string, proof: string): Result => {
    const o = orders.find((x) => x.id === id);
    if (!o) return fail('Pesanan tidak ditemukan.');
    if (o.payment !== 'qris') return fail('Metode bayar pesanan ini bukan QRIS.');
    if (o.status === 'konfirmasi-ongkir') return fail('Tunggu admin mengonfirmasi ongkir sebelum membayar.');
    if (o.status === 'dibatalkan') return fail('Pesanan sudah dibatalkan.');
    if (o.payStatus !== 'belum' && o.payStatus !== 'ditolak') return fail('Bukti bayar sudah diterima.');
    patchOrder(id, { proof, payStatus: 'verifikasi', rejectReason: undefined });
    return { ok: true, data: true };
  };

  // ===== Alur: reservasi meja =====
  const addReservation = (r: { name: string; phone: string; date: string; time: string; people: number; note: string }): Result<Reservation> => {
    if (r.name.trim().length < 2) return fail('Nama minimal 2 karakter.');
    const phone = normalizePhone(r.phone);
    if (!phone) return fail('Nomor WhatsApp tidak valid.');
    if (!r.date || r.date < wibToday()) return fail('Tanggal reservasi minimal hari ini.');
    if (r.date === wibToday() && r.time && toMin(r.time) < wibMinutes()) return fail('Jam reservasi hari ini tidak boleh lebih awal dari jam sekarang.');
    if (!r.time || !inOpenHours(r.time)) return fail(`Jam reservasi harus dalam jam buka ${settings.openHour}–${settings.closeHour}.`);
    if (r.people < 1 || r.people > settings.maxGuests) return fail(`Jumlah tamu 1 sampai ${settings.maxGuests} orang.`);
    if (r.note.length > 300) return fail('Catatan maksimal 300 karakter.');
    const res: Reservation = { ...r, name: r.name.trim(), phone, id: uid(), code: newResCode(), status: 'menunggu', createdAt: now() };
    setReservations((prev) => [res, ...prev]);
    return { ok: true, data: res };
  };
  const lookupReservation = (code: string, phone: string) => {
    const n = code.replace(/\D/g, '');
    const last4 = phone.replace(/\D/g, '').slice(-4);
    return reservations.find((r) => r.code.replace(/\D/g, '') === n && n.length > 0 && last4.length === 4 && r.phone.endsWith(last4)) ?? null;
  };
  const cancelReservation = (id: string): Result => {
    const r = reservations.find((x) => x.id === id);
    if (!r) return fail('Reservasi tidak ditemukan.');
    if (r.status !== 'menunggu' && r.status !== 'dikonfirmasi') return fail('Reservasi ini tidak bisa dibatalkan.');
    if (r.fromPaket) return fail('Reservasi ini bagian dari pesanan paket. Batalkan lewat halaman status pesanan.');
    setReservations((prev) => prev.map((x) => (x.id === id ? { ...x, status: 'dibatalkan' } : x)));
    return { ok: true, data: true };
  };
  const decideReservation = (id: string, status: 'dikonfirmasi' | 'ditolak', reason?: string): Result => {
    if (!can('reservasi')) return fail('Anda tidak punya hak untuk aksi ini.');
    setReservations((prev) => prev.map((r) => (r.id === id && r.status === 'menunggu' ? { ...r, status, rejectReason: reason } : r)));
    return { ok: true, data: true };
  };

  // ===== Alur: master data (menu, kategori, promo, stok, pengguna, pengaturan) =====
  const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]);
  const upsertMenu = (x: MenuItem) => setMenu((prev) => upsert(prev, x));
  const deleteMenu = (id: string) => setMenu((prev) => prev.filter((x) => x.id !== id));
  const upsertCategory = (c: Category) => setCategories((prev) => upsert(prev, c));
  const upsertPromo = (p: Promo) => setPromos((prev) => upsert(prev, p));
  const deletePromo = (id: string) => setPromos((prev) => prev.filter((p) => p.id !== id));
  const logStock = (stockId: string, change: number, after: number, reason: string) =>
    setStockLogs((prev) => [{ id: uid(), stockId, change, after, reason, by: actor, at: now() }, ...prev]);
  const upsertStock = (s: StockItem) => {
    const old = stock.find((x) => x.id === s.id);
    setStock((prev) => upsert(prev, s));
    if (!old) logStock(s.id, s.stock, s.stock, 'Bahan baru');
    else if (old.stock !== s.stock) logStock(s.id, s.stock - old.stock, s.stock, 'Ubah data bahan');
  };
  const adjustStock = (id: string, change: number, reason: string): Result => {
    const s = stock.find((x) => x.id === id);
    if (!s) return fail('Bahan tidak ditemukan.');
    if (!change) return fail('Perubahan jumlah tidak boleh 0.');
    if (!reason.trim()) return fail('Alasan wajib diisi.');
    const after = Math.max(0, s.stock + change);
    setStock((prev) => prev.map((x) => (x.id === id ? { ...x, stock: after } : x)));
    logStock(id, change, after, reason.trim());
    return { ok: true, data: true };
  };
  const deleteStock = (id: string) => setStock((prev) => prev.filter((s) => s.id !== id));
  const upsertUser = (u: User): Result => {
    if (!can('pengguna')) return fail('Hanya pemilik yang bisa mengelola pengguna.');
    if (!u.name.trim() || !u.username.trim() || u.password.length < 6) return fail('Isi nama, username, dan kata sandi minimal 6 karakter.');
    if (users.some((x) => x.id !== u.id && (x.username === u.username || (u.email && x.email === u.email)))) return fail('Username atau email sudah dipakai.');
    setUsers((prev) => upsert(prev, { ...u, username: u.username.trim().toLowerCase(), email: u.email.trim().toLowerCase() }));
    return { ok: true, data: true };
  };
  const deleteUser = (id: string): Result => {
    if (!can('pengguna')) return fail('Hanya pemilik yang bisa mengelola pengguna.');
    if (id === session?.userId) return fail('Tidak bisa menghapus akun sendiri.');
    setUsers((prev) => prev.filter((u) => u.id !== id));
    return { ok: true, data: true };
  };
  const saveSettings = (s: Settings) => setSettings(s);
  const saveRec = (r: Partial<typeof rec>) => setRec((prev) => ({ ...prev, ...r }));

  // ===== Alur: login panel internal =====
  // Returns null on success, otherwise the message to show.
  const login = async (identifier: string, password: string): Promise<string | null> => {
    try {
      const r = await apiPost<{ user: ServerUser }>('/auth/login', { identifier, password });
      beginSession();
      setSession(toSession(r.user));
      return null;
    } catch (e) {
      const detail = e instanceof ApiError ? (e.body as { detail?: unknown } | null)?.detail : undefined;
      return typeof detail === 'string' ? detail : 'Server tidak bisa dihubungi.';
    }
  };
  const logout = () => endSession('/admin/login');
  const resetAll = () => { ALL_KEYS.forEach((k) => localStorage.removeItem(KEY(k))); window.location.href = '/'; };

  return {
    users, categories, menu, cart, orders, reservations, promos, stock, stockLogs, settings, session, sessionReady, rec, publicReady,
    can, addToCart, setCartQty, clearCart, cartItems, cartCount, cartQuote, quote, bannerPromos, recommend,
    placeOrder, forwardToKitchen, completeOrder, cancelOrder, markPaid, verifyPayment, rejectPayment,
    setShippingFee, setPickupConfirmed, lookupOrder, orderByToken, uploadProof, customerCancel,
    addReservation, lookupReservation, cancelReservation, decideReservation, upsertMenu, deleteMenu, upsertCategory, upsertPromo, deletePromo,
    upsertStock, adjustStock, deleteStock, upsertUser, deleteUser, saveSettings, saveRec, login, logout, resetAll,
  };
}

export type StoreValue = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue();
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus dipakai di dalam StoreProvider');
  return ctx;
}

// Membaca gambar menjadi data URL terkompresi (bukti bayar & QRIS) agar muat di localStorage
// eslint-disable-next-line react-refresh/only-export-components
export function readImage(file: File, maxBytes = 5_000_000, maxSide = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Format gambar harus JPG, PNG, atau WebP.'));
    if (file.size > maxBytes) return reject(new Error('Ukuran gambar maksimal 5 MB.'));
    const r = new FileReader();
    r.onerror = () => reject(new Error('Gagal membaca gambar.'));
    r.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Gagal membaca gambar.'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(r.result);
    };
    r.readAsDataURL(file);
  });
}
