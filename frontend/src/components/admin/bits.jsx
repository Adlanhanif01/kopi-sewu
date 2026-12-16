import { Pill } from "../ui.jsx";
import { persen } from "../../lib/format.js";

export const AMBER = "#E67E22";
export const AMBER_LIGHT = "#F2B880";
// Dua seri kategorikal (QRIS vs Tunai) memakai slot 1 & 2 palet tervalidasi: biru dan oranye, selalu dengan legenda + label.
export const C_QRIS = "#257de0";
export const C_TUNAI = "#f47230";
export const C_RAIN = "#257de0";
export const axis = {
  tickLine: false,
  axisLine: false,
  tick: { fill: "#7a6a60" },
};
export const grid = {
  vertical: false,
  stroke: "#3e272312",
  strokeDasharray: "3 3",
};

export const Legend = ({ items }) => (
  <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-muted">
    {items.map(([c, t, shape]) => (
      <li key={t} className="flex items-center gap-1.5">
        <span
          className={
            shape === "line" ? "h-0.5 w-4 rounded" : "size-2.5 rounded-full"
          }
          style={{ background: c }}
          aria-hidden
        />
        {t}
      </li>
    ))}
  </ul>
);

/** Pill perubahan vs periode sebelumnya. */
export function Delta({ value, label = "vs periode sebelumnya" }) {
  if (value == null)
    return <span className="opacity-70">Tanpa periode pembanding</span>;
  const up = value >= 0;
  return (
    <span className={up ? "text-emerald" : "text-red"}>
      {up ? "▲" : "▼"} {persen(Math.abs(value).toFixed(1))}%{" "}
      <span className="font-medium text-muted">{label}</span>
    </span>
  );
}

export const EmptyState = ({
  children = "Data belum tersedia untuk periode ini.",
}) => (
  <p className="rounded-2xl bg-cream py-10 text-center text-sm text-muted">
    {children}
  </p>
);

export const STATUS = {
  cocok: ["Cocok", "ok"],
  perlu_cek: ["Perlu cek", "warn"],
  selisih_tinggi: ["Selisih tinggi", "bad"],
  data_tidak_lengkap: ["Data tidak lengkap", "muted"],
  berjalan: ["Berjalan", "dark"],
};
export const StatusPill = ({ s }) => {
  const [t, tone] = STATUS[s] ?? [s, "muted"];
  return <Pill tone={tone}>{t}</Pill>;
};

export const th = "px-3 py-2 text-[11px] font-semibold tracking-wider";
