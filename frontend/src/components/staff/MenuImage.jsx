import { useState } from "react";
import Icon from "../Icon.jsx";

const TONE = {
  Kopi: { bg: "bg-amber-soft", liquid: "#8a5a3c" },
  "Non Kopi": { bg: "bg-emerald-soft", liquid: "#5fae7a" },
  Botolan: { bg: "bg-sand", liquid: "#6b4a3a" },
};

function Art({ category, liquid }) {
  if (category === "Botolan") {
    return (
      <svg viewBox="0 0 80 60" className="h-[78%]" aria-hidden="true">
        <ellipse cx="40" cy="55" rx="16" ry="3" fill="#3E2723" opacity=".1" />
        <rect x="35" y="6" width="10" height="7" rx="2" fill="#3E2723" />
        <path
          d="M36 13h8v6c5 3 8 6 8 11v20a4 4 0 0 1-4 4H32a4 4 0 0 1-4-4V30c0-5 3-8 8-11z"
          fill="#fff"
          stroke="#3E2723"
          strokeOpacity=".2"
          strokeWidth="1.2"
        />
        <path
          d="M29.2 34h21.6v16a3 3 0 0 1-3 3H32.2a3 3 0 0 1-3-3z"
          fill={liquid}
        />
        <rect
          x="33"
          y="38"
          width="14"
          height="8"
          rx="1.5"
          fill="#fff"
          opacity=".85"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 60" className="h-[78%]" aria-hidden="true">
      <ellipse cx="40" cy="54" rx="22" ry="3.5" fill="#3E2723" opacity=".1" />
      <path
        d="M22 18h36l-4 32a4 4 0 0 1-4 3.5H30a4 4 0 0 1-4-3.5z"
        fill="#fff"
        stroke="#3E2723"
        strokeOpacity=".2"
        strokeWidth="1.2"
      />
      <path
        d="M24.2 30h31.6l-2.4 20a3 3 0 0 1-3 2.6H29.6a3 3 0 0 1-3-2.6z"
        fill={liquid}
      />
      <rect x="19" y="13" width="42" height="6" rx="3" fill="#3E2723" />
      <rect
        x="31"
        y="36"
        width="18"
        height="9"
        rx="2"
        fill="#fff"
        opacity=".85"
      />
    </svg>
  );
}

/**
 * Slot foto menu. Placeholder ilustrasi selalu ada di bawah; kalau `src` terisi dan berhasil dimuat,
 * foto menutupinya. Kalau gagal dimuat (offline / tautan salah) placeholder tetap terlihat.
 * Ganti foto cukup dengan mengisi `image_url` di data menu.
 */
export default function MenuImage({ name, category, src, className = "" }) {
  const [ok, setOk] = useState(false);
  const [failed, setFailed] = useState(false);
  const tone = TONE[category] ?? TONE.Kopi;

  return (
    <div
      className={`relative grid aspect-[4/3] w-full place-items-center overflow-hidden ${tone.bg} ${className}`}
      role="img"
      aria-label={`Foto ${name}${ok ? "" : " (placeholder)"}`}
    >
      <Art category={category} liquid={tone.liquid} />
      {!ok && (
        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-white/85 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted">
          <Icon name="image" size={10} strokeWidth={2.2} /> Foto
        </span>
      )}
      {src && !failed && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setOk(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${ok ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}
