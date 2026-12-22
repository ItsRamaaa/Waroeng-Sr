import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { apiDelete, apiGet, apiPost, apiPostForm, apiPut, ApiError } from './api';
import { beginSession, endSession } from './session';
import { useStaffData } from './staffData';
import { dataUrlToFile, errorMessage } from './customerApi';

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
  bestSeller: boolean; isBestSeller?: boolean; salesRank?: number | null; available: boolean; recTimes: RecTime[]; photo?: string;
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
  minDelay: number; paketQuota: number; preOrderDays: number; gofood: string; grabfood: string; instagram?: string;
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
// "https://instagram.com/nama_akun?igsh=..." -> "Instagram @nama_akun"
export const instagramLabel = (url?: string) => {
  const user = url?.match(/instagram\.com\/([A-Za-z0-9._]+)/i)?.[1];
  return user && !['p', 'reel', 'explore', 'stories'].includes(user) ? `Instagram @${user}` : 'Instagram';
};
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

const SEED_SETTINGS: Settings = {
  qris: '/foto/qris/qris.jpeg', acceptTakeaway: true, acceptDinein: true, acceptDelivery: true,
  minDelay: 30, paketQuota: 10, preOrderDays: 1, gofood: 'https://gofood.co.id', grabfood: 'https://food.grab.com', instagram: 'https://instagram.com',
  openHour: '09.00', closeHour: '20.00', wa: '6281229201970', maxGuests: 30, holdMinutes: 30, requirePaidQris: true,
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
    catch { toast.error('Penyimpanan browser penuh.'); }
  }, [k, v]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === k && e.newValue) setV(JSON.parse(e.newValue) as T); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [k]);
  return [v, setV] as const;
}
// Data publik dari server: dimuat saat halaman dibuka, dan dimuat ulang setelah admin menyimpan.
const LOAD_ERROR = 'Data dari server gagal dimuat. Pastikan backend berjalan, lalu muat ulang halaman.';
function useServerState<T>(path: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const reload = useCallback(async () => {
    try { setV(await apiGet<T>(path)); }
    catch { toast.error(LOAD_ERROR, { id: 'public-load' }); }
    finally { setReady(true); }
  }, [path]);
  useEffect(() => { void reload(); }, [reload]);
  return [v, setV, ready, reload] as const;
}
const NO_CATEGORIES: Category[] = [];
const NO_MENU: MenuItem[] = [];
const NO_PROMOS: Promo[] = [];

// ---------- Masukan pesanan kasir ----------
export interface KasirInput {
  type: 'makan-tempat' | 'bawa-pulang'; payment: 'tunai' | 'qris'; items: CartItem[];
  name?: string; tableNo?: string; cashReceived?: number;
}
type Result<T = true> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

type ServerUser = { id: string; name: string; role: Role };
const toSession = (u: ServerUser) => ({ userId: u.id, role: u.role, name: u.name });

function useStoreValue() {
  const [publicCategories, , categoriesReady, reloadCategories] = useServerState<Category[]>('/categories', NO_CATEGORIES);
  const [menu, , menuReady, reloadMenu] = useServerState<MenuItem[]>('/menu', NO_MENU);
  const [cart, setCart] = usePersistent<CartItem[]>('cart', []);
  const [publicPromos, , , reloadPromos] = useServerState<Promo[]>('/promos', NO_PROMOS);
  const [settings, , settingsReady, reloadSettings] = useServerState<Settings>('/settings', SEED_SETTINGS);
  // The login lives in an httpOnly cookie, so ask the server who we are.
  const [session, setSession] = useState<{ userId: string; role: Role; name: string } | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    apiGet<{ user: ServerUser }>('/auth/me')
      .then((r) => setSession(toSession(r.user)))
      .catch(() => { /* not logged in */ })
      .finally(() => setSessionReady(true));
  }, []);
  // Pesanan & reservasi (Tahap 4): sumbernya server, sesuai hak akses peran.
  const expire = useCallback(() => setSession(null), []);
  const role = session?.role;
  const [serverOrders, refreshOrders] = useStaffData<Order & { hasProof?: boolean }>(
    '/orders', !!role && (hasPerm(role, 'pesanan') || hasPerm(role, 'dashboard') || hasPerm(role, 'dapur')), expire);
  // Server hanya mengirim penanda hasProof; gambarnya diambil dari endpoint khusus staf.
  const orders: Order[] = serverOrders.map((o) => ({
    ...o, proof: o.hasProof ? `/api/orders/${o.id}/proof?v=${o.payStatus}` : undefined,
  }));
  const [serverReservations, refreshReservations] = useStaffData<Reservation>(
    '/reservations', !!role && hasPerm(role, 'reservasi'), expire);
  const reservations = [...serverReservations].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Data admin (Tahap 5): hanya dimuat untuk peran yang berhak.
  const allowed = (p: Perm) => !!role && hasPerm(role, p);
  const [allCategories, refreshCategories] = useStaffData<Category>('/categories/all', allowed('menu'), expire);
  const [allPromos, refreshPromos] = useStaffData<Promo>('/promos/all', allowed('promo'), expire);
  const [stock, refreshStock] = useStaffData<StockItem>('/stock', allowed('stok'), expire);
  const [stockLogs, refreshStockLogs] = useStaffData<StockLog>('/stock/logs', allowed('stok'), expire);
  const [serverUsers, refreshUsers] = useStaffData<Omit<User, 'password'>>('/users', allowed('pengguna'), expire);
  const users: User[] = serverUsers.map((u) => ({ ...u, password: '' }));
  const categories = allowed('menu') ? allCategories : publicCategories;
  const promos = allowed('promo') ? allPromos : publicPromos;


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
  const [recVersion, setRecVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    RECTIMES.forEach(({ id }) => {
      apiGet<{ items: MenuItem[] }>(`/recommendations?time=${id}`)
        .then((r) => { if (alive) setRecServer((prev) => ({ ...prev, [id]: r.items })); })
        .catch(() => { if (alive) toast.error(LOAD_ERROR, { id: 'public-load' }); });
    });
    return () => { alive = false; };
  }, [recVersion]);
  const recommend = (t: RecTime): MenuItem[] => recServer[t] ?? [];
  // Muat ulang menu (label Best Seller) dan rekomendasi setelah aturan diubah.
  const refreshRecs = async () => { await reloadMenu(); setRecVersion((n) => n + 1); };
  const publicReady = menuReady && categoriesReady && settingsReady;

  // ===== Alur: pesanan & reservasi staf (aturan diperiksa server) =====
  const send = async <T,>(path: string, body?: unknown): Promise<Result<T>> => {
    try {
      return { ok: true, data: await apiPost<T>(path, body) };
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) expire();
      return fail(errorMessage(e));
    } finally {
      // Segarkan juga saat gagal: mungkin datanya sudah diubah staf lain.
      if (path.startsWith('/orders')) await refreshOrders();
      if (hasPerm(role ?? 'dapur', 'reservasi')) await refreshReservations();
    }
  };
  const act = (id: string, action: string, body?: unknown) => send<Order>(`/orders/${id}/${action}`, body);
  const createKasirOrder = (o: KasirInput) => send<Order>('/orders/kasir', o);
  const forwardToKitchen = (id: string) => act(id, 'forward');
  const completeOrder = (id: string) => act(id, 'complete');
  const cancelOrder = (id: string, reason: string) => act(id, 'cancel', { reason });
  const markPaid = (id: string) => act(id, 'paid');
  const verifyPayment = (id: string) => act(id, 'verify');
  const rejectPayment = (id: string, reason: string) => act(id, 'reject', { reason });
  const setShippingFee = (id: string, fee: number) => act(id, 'shipping', { fee });
  const setPickupConfirmed = (id: string, time: string) => act(id, 'pickup', { time });
  const decideReservation = (id: string, status: 'dikonfirmasi' | 'ditolak', reason = '') =>
    send<Reservation>(`/reservations/${id}/decide`, { status, reason });

  // ===== Alur: master data (menu, kategori, promo, stok, pengguna, pengaturan) =====
  // Semua aturan diperiksa server; setelah menyimpan (berhasil atau gagal) datanya dimuat ulang.
  const change = async (request: () => Promise<unknown>, ...reloads: (() => Promise<unknown>)[]): Promise<Result> => {
    try {
      await request();
      return { ok: true, data: true };
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) expire();
      return fail(errorMessage(e));
    } finally {
      await Promise.all(reloads.map((r) => r()));
    }
  };
  const menuChanged = async () => { await reloadMenu(); setRecVersion((n) => n + 1); };
  const upsertMenu = (x: MenuItem) => change(() => (menu.some((m) => m.id === x.id) ? apiPut(`/menu/${x.id}`, x) : apiPost('/menu', x)), menuChanged);
  const deleteMenu = (id: string) => change(() => apiDelete(`/menu/${id}`), menuChanged);
  const upsertCategory = (c: Category) => change(
    () => (categories.some((x) => x.id === c.id) ? apiPut(`/categories/${c.id}`, c) : apiPost('/categories', c)),
    refreshCategories, reloadCategories);
  const upsertPromo = (p: Promo) => change(() => (promos.some((x) => x.id === p.id) ? apiPut(`/promos/${p.id}`, p) : apiPost('/promos', p)), refreshPromos, reloadPromos);
  const deletePromo = (id: string) => change(() => apiDelete(`/promos/${id}`), refreshPromos, reloadPromos);
  const upsertStock = (x: StockItem) => change(() => (stock.some((s) => s.id === x.id) ? apiPut(`/stock/${x.id}`, x) : apiPost('/stock', x)), refreshStock, refreshStockLogs);
  const adjustStock = (id: string, amount: number, reason: string) => change(() => apiPost(`/stock/${id}/adjust`, { change: amount, reason }), refreshStock, refreshStockLogs);
  const deleteStock = (id: string) => change(() => apiDelete(`/stock/${id}`), refreshStock);
  const upsertUser = (u: User) => change(() => (users.some((x) => x.id === u.id) ? apiPut(`/users/${u.id}`, u) : apiPost('/users', u)), refreshUsers);
  const deleteUser = (id: string) => change(() => apiDelete(`/users/${id}`), refreshUsers);
  // Gambar QRIS punya endpoint sendiri; PUT /settings mengabaikannya.
  const saveSettings = (x: Settings) => change(async () => {
    await apiPut('/settings', x);
    if (x.qris.startsWith('data:')) {
      const form = new FormData();
      form.append('file', await dataUrlToFile(x.qris, 'qris.jpg'));
      await apiPostForm('/settings/qris', form);
    }
  }, reloadSettings);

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

  return {
    users, categories, menu, cart, orders, reservations, promos, stock, stockLogs, settings, session, sessionReady, publicReady,
    can, addToCart, setCartQty, clearCart, cartItems, cartCount, cartQuote, quote, bannerPromos, recommend, refreshRecs,
    createKasirOrder, forwardToKitchen, completeOrder, cancelOrder, markPaid, verifyPayment, rejectPayment,
    setShippingFee, setPickupConfirmed, decideReservation, upsertMenu, deleteMenu, upsertCategory, upsertPromo, deletePromo,
    upsertStock, adjustStock, deleteStock, upsertUser, deleteUser, saveSettings, login, logout,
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
