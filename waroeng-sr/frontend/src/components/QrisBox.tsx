import { useStore, rp, readImage } from '@/lib/store';
import { toast } from 'sonner';

// Kotak QRIS + unggah bukti bayar (wajib sebelum pesanan QRIS dikirim)
export default function QrisBox({ total, proof, onProof }: { total: number; proof?: string; onProof: (d: string) => void }) {
  const { settings } = useStore();
  const onFile = (f: File | null) => { if (f) readImage(f).then(onProof).catch((e: Error) => toast.error(e.message)); };
  return (
    <div className="bg-[#F2FBF5] rounded-2xl p-5 border border-[#CDE8D8] space-y-4" data-testid="bagian-qris">
      <div className="flex flex-col sm:flex-row gap-5 items-start">
        <div className="w-40 shrink-0 bg-white rounded-xl shadow-sm border border-[#E0EBE4] p-2">
          <img src={settings.qris} alt="QRIS Tengkleng Djowo Mbah Sum" className="w-full rounded-lg" data-testid="qris-image" />
          {settings.qris && (
            <a
              href={settings.qris}
              download="QRIS-Waroeng-SR"
              className="block text-center text-xs font-bold text-[#14452F] underline mt-2"
              data-testid="download-qris"
            >
              Unduh QRIS
            </a>
          )}
        </div>
        <div className="space-y-3 text-sm flex-1 w-full min-w-0">
          <div>
            <h4 className="font-bold text-[#14452F]">Scan QRIS ini</h4>
            <p className="text-[#4B6B5B] text-xs mt-0.5">Bayar tepat sebesar: <b className="text-[#14452F]" data-testid="qris-nominal">{rp(total)}</b></p>
          </div>
          <div className="space-y-1.5">
            <span className="label-b">Unggah bukti pembayaran (wajib)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onFile(e.target.files?.[0] ?? null)} data-testid="input-bukti-bayar" className="w-full max-w-full text-xs text-[#4B6B5B] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#14452F] file:text-white cursor-pointer" />
            {proof ? <img src={proof} alt="Bukti pembayaran" data-testid="preview-bukti" className="h-24 rounded-xl border border-[#E0EBE4]" />
              : <p className="text-[11px] font-bold text-[#D32F2F]" data-testid="bukti-belum">Pesanan belum bisa dikirim sebelum bukti bayar diunggah.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
