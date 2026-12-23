import { useState } from 'react';
import { UtensilsCrossed, Plus } from 'lucide-react';
import { menuPhoto, type MenuItem } from "@/lib/store";

export function PhotoBox({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const show = src && !failed;
  return (
    <div className={`relative bg-[#EAEFEA] flex items-center justify-center overflow-hidden ${className ?? ''}`}>
      {show ? (
        <img src={src} alt={alt} className="absolute inset-0 w-full h-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <UtensilsCrossed className="w-10 h-10 text-[#4B6B5B] opacity-40" aria-hidden />
      )}
    </div>
  );
}

export default function MenuCard({ item, onAdd }: { item: MenuItem; onAdd: () => void }) {
  return (
    <div className="bg-white rounded-3xl border border-[#E0EBE4] overflow-hidden flex flex-col hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
      <PhotoBox src={menuPhoto(item)} alt={item.name} className="h-44">
      </PhotoBox>
      <div className="relative">
        {item.isBestSeller && <span className="badge-red absolute -top-40 left-4">Best Seller</span>}
        {!item.available && <span className="absolute -top-40 right-4 bg-black/70 text-white text-[10px] font-bold px-2.5 py-1 rounded-full">Habis</span>}
      </div>
      <div className="p-5 flex flex-col flex-1">
        <span className="badge-green self-start mb-2">{item.category}</span>
        <h4 className="font-heading font-bold text-lg text-[#14452F] leading-tight">{item.name}</h4>
        <p className="text-xs text-[#4B6B5B] mt-1 flex-1">{item.desc}</p>
        <div className="flex items-center justify-between pt-3 mt-4 border-t border-[#E0EBE4]">
          <div>
            <span className="text-[10px] text-[#8AA396] block">Harga Porsi</span>
            <span className="font-bold text-base text-[#14452F]">Rp {item.price.toLocaleString('id-ID')}</span>
          </div>
          <button
            data-testid={`btn-add-${item.id}`}
            disabled={!item.available}
            onClick={onAdd}
            className="btn-green btn-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" /> Tambah
          </button>
        </div>
      </div>
    </div>
  );
}
