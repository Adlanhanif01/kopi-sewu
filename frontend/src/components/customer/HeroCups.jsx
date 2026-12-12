import { useState } from "react";
import CupArt from "./CupArt.jsx";
import BrandMark from "../BrandMark.jsx";

// Menu yang diutamakan tampil di samping judul. Kalau tidak ada / habis, diganti cup lain.
const FAVORITES = ["MNU-06", "MNU-08", "MNU-09"]; // kiri, tengah, kanan

const SLOTS = [
  "left-0 top-[16%] z-0 -rotate-12",
  "left-[30%] top-0 z-10 md:left-[24%]",
  "right-0 top-[18%] z-0 rotate-12",
];

/** Tiga foto menu tersusun seperti kipas + stiker logo, diletakkan di samping judul hero. */
export default function HeroCups({ menus = [], onSelectMenu, className = "" }) {
  const [failed, setFailed] = useState(() => new Set());

  const cups = menus.filter(
    (m) =>
      m.unit_type === "cup" &&
      m.is_available &&
      m.image_url &&
      !failed.has(m.menu_id),
  );
  const favorites = FAVORITES.map((id) => cups.find((m) => m.menu_id === id));
  const spares = cups.filter((m) => !FAVORITES.includes(m.menu_id));
  const picks = favorites.map((m) => m ?? spares.shift());

  return (
    <div className={`relative shrink-0 ${className}`}>
      {picks.map((m, i) => (
        <div
          key={i}
          className={`absolute h-[72%] w-[40%] md:h-[68%] md:w-[52%] ${SLOTS[i]}`}
        >
          <button
            type="button"
            disabled={!m}
            onClick={() => onSelectMenu?.(m)}
            aria-label={m ? `Lihat detail ${m.menu_name}` : "Memuat foto menu"}
            style={{ animationDelay: `${i * 120}ms` }}
            className="hero-cup block size-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#fff3e4] to-[#f3d9bc] shadow-float ring-2 ring-white/70 transition-[translate] duration-300 hover:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-amber"
          >
            {m ? (
              <img
                src={m.image_url}
                alt=""
                decoding="async"
                referrerPolicy="no-referrer"
                draggable="false"
                onError={() => setFailed((s) => new Set(s).add(m.menu_id))}
                className="size-full scale-[1.2] object-contain mix-blend-multiply"
              />
            ) : (
              <CupArt className="m-auto h-[80%] w-full" />
            )}
          </button>
        </div>
      ))}

      <span className="absolute bottom-0 left-1/2 z-20 grid aspect-square w-[27%] -translate-x-1/2 md:w-[40%] place-items-center rounded-full bg-cream shadow-float ring-2 ring-amber">
        <BrandMark size={72} className="size-[86%]" />
      </span>
    </div>
  );
}
