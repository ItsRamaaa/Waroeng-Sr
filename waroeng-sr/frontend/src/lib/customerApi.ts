// Panggilan API sisi pelanggan: pesanan, bukti bayar, status, dan reservasi.
import { apiGet, apiPost, apiPostForm, ApiError } from './api';
import type { Order, Reservation } from './store';

// Pesanan yang dikembalikan server untuk pelanggan: tanpa berkas bukti, hanya penanda hasProof.
export type TrackedOrder = Order & { hasProof?: boolean };
export type Courier = 'Go Send' | 'Grab Express' | 'Shopee';

export interface OrderPayload {
  type: Order['type'];
  payment: 'kasir' | 'qris';
  name: string;
  phone: string;
  note?: string;
  items?: { menuId: string; qty: number }[];
  pickupAsap?: boolean;
  pickupTime?: string;
  people?: number;
  tableNo?: string;
  pkg?: {
    date: string; time: string;
    unggas?: string; size?: 'ons' | 'kg'; qty?: number; people?: number; reserve?: boolean;
    ekor?: number; ayam?: number; entok?: number; bebek?: number;
    courier?: Courier; address?: string;
  };
}

// Pesan galat yang aman ditampilkan ke pelanggan.
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const detail = (e.body as { detail?: unknown } | null)?.detail;
    if (typeof detail === 'string') return detail;
    if (e.status === 422) return 'Ada isian yang belum benar. Periksa kembali formulir Anda.';
    if (e.status === 413) return 'Ukuran gambar maksimal 5 MB.';
    return `Terjadi kesalahan (${e.status}). Coba lagi.`;
  }
  if (e instanceof TypeError) return 'Server tidak bisa dihubungi. Coba lagi sebentar lagi.';
  if (e instanceof Error) return e.message;
  return 'Terjadi kesalahan. Coba lagi.';
}

// readImage() menghasilkan data URL JPEG terkompresi; server menerima berkas, jadi ubah kembali.
export async function dataUrlToFile(dataUrl: string, name = 'bukti-bayar.jpg'): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type || 'image/jpeg' });
}

export function createOrder(payload: OrderPayload, proof?: File) {
  const form = new FormData();
  form.append('data', JSON.stringify(payload));
  if (proof) form.append('proof', proof);
  return apiPostForm<TrackedOrder>('/orders', form);
}

export const trackByToken = (token: string) => apiGet<TrackedOrder>(`/orders/track/${encodeURIComponent(token)}`);
export const trackByNumber = (number: string, phone: string) => apiPost<TrackedOrder>('/orders/track', { number, phone });

export function uploadProofFile(orderId: string, token: string, file: File) {
  const form = new FormData();
  form.append('token', token);
  form.append('proof', file);
  return apiPostForm<TrackedOrder>(`/orders/${orderId}/proof`, form);
}

export const cancelOrderByCustomer = (orderId: string, token: string, reason: string) =>
  apiPost<TrackedOrder>(`/orders/${orderId}/cancel-customer`, { token, reason });

export const createReservation = (r: { name: string; phone: string; date: string; time: string; people: number; note: string }) =>
  apiPost<Reservation>('/reservations', r);
export const lookupReservationApi = (code: string, phone: string) => apiPost<Reservation>('/reservations/lookup', { code, phone });
export const cancelReservationApi = (code: string, phone: string) => apiPost<Reservation>('/reservations/cancel', { code, phone });
