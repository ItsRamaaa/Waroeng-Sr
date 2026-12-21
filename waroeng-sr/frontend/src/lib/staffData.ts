// Data staf dari server: dimuat saat login, lalu disegarkan tiap 10 detik.
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiGet, ApiError } from './api';

export function useStaffData<T>(path: string, enabled: boolean, onExpired: () => void) {
  const [data, setData] = useState<T[]>([]);
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const d = await apiGet<T[]>(path);
      if (mine === latest.current) setData(d); // abaikan jawaban lama
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpired();
      else toast.error('Data gagal dimuat dari server.', { id: 'staff-load' });
    }
  }, [path, onExpired]);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const id = setInterval(() => { void refresh(); }, 10000);
    return () => { clearInterval(id); latest.current++; setData([]); };
  }, [enabled, refresh]);
  return [data, refresh] as const;
}
