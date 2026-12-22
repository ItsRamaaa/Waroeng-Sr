import { useEffect, useRef, useState } from "react";
import { apiGet, apiPut } from "@/lib/api";
import { errorMessage } from "@/lib/customerApi";
import {
  useStore,
  RECTIMES,
  type RecTime,
  type RecMode,
  type RecRules,
} from "@/lib/store";
import { toast } from "sonner";

type Rec = {
  mode: RecMode;
  count: number;
  hide: boolean;
  rules: RecRules;
  bestMode?: "manual" | "otomatis";
};

export default function AdminRekomendasi() {
  const { menu, refreshRecs } = useStore();
  const [rec, setRec] = useState<Rec | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const load = () =>
    apiGet<Rec>("/recommendations/rules")
      .then(setRec)
      .catch((e) => {
        toast.error(errorMessage(e), { id: "rec" });
      });
  useEffect(() => {
    void load();
  }, []);
  if (!rec) return <p className="text-sm text-[#4B6B5B]">Memuat…</p>;
  const {
    mode: recMode,
    count: recCount,
    hide: hideSoldOut,
    rules: recRules,
  } = rec;
  // Simpan berurutan agar klik cepat tidak saling menimpa.
  const saveRecs = (
    mode: RecMode,
    count: number,
    hide: boolean,
    rules: RecRules,
  ) => {
    const next = { ...rec, mode, count, hide, rules };
    setRec(next);
    queue.current = queue.current
      .then(() => apiPut("/recommendations/rules", next))
      .then(refreshRecs)
      .catch((e) => {
        toast.error(errorMessage(e));
        return load();
      });
  };

  const setBestMode = (bestMode: "manual" | "otomatis") => {
    const next = { ...rec, bestMode };
    setRec(next);
    queue.current = queue.current
      .then(() => apiPut("/recommendations/rules", next))
      .then(refreshRecs)
      .then(() => {
        toast.success("Mode Best Seller diperbarui");
      })
      .catch((e) => {
        toast.error(errorMessage(e));
        return load();
      });
  };

  const toggleMenu = (t: RecTime, id: string) => {
    const cur = recRules[t] ?? [];
    const next = {
      ...recRules,
      [t]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    };
    saveRecs(recMode, recCount, hideSoldOut, next);
  };
  const setMode = (m: "manual" | "otomatis" | "gabungan") => {
    saveRecs(m, recCount, hideSoldOut, recRules);
    toast.success("Mode rekomendasi diperbarui");
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="overline-b">FITUR REKOMENDASI</p>
        <h1 className="h-serif text-3xl mt-1">Rekomendasi per Waktu</h1>
        <p className="text-sm text-[#4B6B5B] mt-1">
          Rekomendasi di Beranda & Menu berubah otomatis mengikuti jam WIB (Pagi
          09–11, Siang 11–14, Sore 14–17, Malam 17–tutup).
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="card-b space-y-4" data-testid="pengaturan-rekomendasi">
          <h3 className="font-heading font-bold text-xl text-[#14452F]">
            Mode
          </h3>
          {(
            [
              {
                id: "manual",
                label: "Manual",
                desc: "Aturan per waktu diatur admin.",
              },
              {
                id: "otomatis",
                label: "Otomatis",
                desc: "Dari data penjualan pesanan.",
              },
              {
                id: "gabungan",
                label: "Gabungan",
                desc: "Aturan manual + data penjualan.",
              },
            ] as const
          ).map((m) => (
            <label
              key={m.id}
              className="flex items-start gap-3 text-sm cursor-pointer"
            >
              <input
                type="radio"
                name="mode"
                checked={recMode === m.id}
                onChange={() => setMode(m.id)}
                className="accent-[#14452F] mt-0.5"
                data-testid={`mode-${m.id}`}
              />
              <span>
                <b className="text-[#14452F]">{m.label}</b>
                <br />
                <span className="text-xs text-[#4B6B5B]">{m.desc}</span>
              </span>
            </label>
          ))}
          <div>
            <label className="label-b">Jumlah menu yang tampil</label>
            <input
              type="number"
              placeholder="0"
              min={1}
              max={8}
              value={recCount || ""}
              onChange={(e) =>
                saveRecs(
                  recMode,
                  Math.max(1, Math.min(8, Number(e.target.value))),
                  hideSoldOut,
                  recRules,
                )
              }
              data-testid="input-rec-count"
              className="input-b"
            />
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={hideSoldOut}
              onChange={(e) =>
                saveRecs(recMode, recCount, e.target.checked, recRules)
              }
              data-testid="input-rec-hide-soldout"
              className="w-4 h-4 accent-[#14452F]"
            />
            <span>Sembunyikan menu yang habis</span>
          </label>
          <div className="pt-4 border-t border-[#E0EBE4] space-y-2">
            <h3 className="font-heading font-bold text-xl text-[#14452F]">
              Best Seller
            </h3>
            {(
              [
                {
                  id: "manual",
                  label: "Manual",
                  desc: "Sesuai centang di halaman Menu.",
                },
                {
                  id: "otomatis",
                  label: "Otomatis",
                  desc: "3 menu terlaris 30 hari (lunas, minimal 5 porsi). Jika belum cukup, pakai centang manual.",
                },
              ] as const
            ).map((m) => (
              <label
                key={m.id}
                className="flex items-start gap-3 text-sm cursor-pointer"
              >
                <input
                  type="radio"
                  name="best-mode"
                  checked={(rec.bestMode ?? "manual") === m.id}
                  onChange={() => setBestMode(m.id)}
                  className="accent-[#14452F] mt-0.5"
                  data-testid={`best-${m.id}`}
                />
                <span>
                  <b className="text-[#14452F]">{m.label}</b>
                  <br />
                  <span className="text-xs text-[#4B6B5B]">{m.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {RECTIMES.map((t) => (
            <div key={t.id} className="card-b" data-testid={`aturan-${t.id}`}>
              <p className="font-bold text-[#14452F] mb-3">
                {t.label}{" "}
                <span className="text-xs font-normal text-[#4B6B5B]">
                  ({t.jam})
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {menu
                  .filter((m) => m.available)
                  .map((m) => (
                    <button
                      key={m.id}
                      data-testid={`aturan-${t.id}-${m.id}`}
                      onClick={() => toggleMenu(t.id, m.id)}
                      className={`pill ${(recRules[t.id] ?? []).includes(m.id) ? "pill-on" : "pill-off"}`}
                    >
                      {m.name}
                    </button>
                  ))}
              </div>
            </div>
          ))}
          <p className="info-box">
            Aturan dipakai saat mode Manual / Gabungan. Menu yang habis tidak
            pernah direkomendasikan.
          </p>
        </div>
      </div>
    </div>
  );
}
