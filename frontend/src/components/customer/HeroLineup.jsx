import { useState } from "react";
import CupArt from "./CupArt.jsx";

// Urutan: kiri, tengah, kanan. Kalau tidak tersedia, diganti cup lain.
const FAVORITES = ["MNU-02", "MNU-08", "MNU-09"];

// Foto punya ruang putih lebar di sekeliling gelas, jadi kotaknya dibuat saling menimpa.
const SPOTS = [
  "left-[-21%] h-[86%] z-0",
  "left-[9%] h-full z-10",
  "right-[-21%] h-[86%] z-0",
];

/**
 * Khusus HP: tiga gelas berdiri berjajar di satu latar krem, mengisi sisa tinggi layar utama.
 * mix-blend-multiply meleburkan latar putih foto, jadi tidak tampak seperti kartu tempelan.
 */
export default function HeroLineup({ menus = [], onSelectMenu }) {
  const [failed, setFailed] = useState(() => new Set());

  const cups = menus.filter(
    (m) =>
      m.unit_type === "cup" &&
      m.is_available &&
      m.image_url &&
      !failed.has(m.menu_id),
  );
  const spares = cups.filter((m) => !FAVORITES.includes(m.menu_id));
  const picks = FAVORITES.map(
    (id) => cups.find((m) => m.menu_id === id) ?? spares.shift(),
  );

  return (
    <div className="relative mt-4 min-h-[9.5rem] [@media(max-height:620px)]:min-h-[5.5rem] max-h-[19rem] flex-1 overflow-hidden rounded-3xl bg-gradient-to-b from-[#fff6ea] to-[#f3d9bc] md:hidden">
      <div className="absolute inset-x-0 bottom-4 top-3">
        {picks.map((m, i) => (
          <button
            key={i}
            type="button"
            disabled={!m}
            onClick={() => onSelectMenu?.(m)}
            aria-label={m ? `Lihat detail ${m.menu_name}` : "Memuat foto menu"}
            style={{ animationDelay: `${i * 90}ms` }}
            className={`hero-cup absolute bottom-0 w-[82%] mix-blend-multiply focus-visible:outline-2 focus-visible:outline-amber ${SPOTS[i]}`}
          >
            {m ? (
              <img
                src={m.image_url}
                alt=""
                decoding="async"
                referrerPolicy="no-referrer"
                draggable="false"
                onError={() => setFailed((s) => new Set(s).add(m.menu_id))}
                className="size-full origin-[50%_82%] scale-[1.15] object-contain object-bottom"
              />
            ) : (
              <CupArt className="mx-auto h-[80%]" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
