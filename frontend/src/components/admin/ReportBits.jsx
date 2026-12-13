import Icon from "../Icon.jsx";
import Reveal from "../Reveal.jsx";

/**
 * Potongan tampilan halaman Laporan admin.
 * Gaya mengikuti kartu "Kelola gerobak" & "Akun staf": kepala espresso gelap,
 * ubin kaca transparan, chip bulat, sudut rounded-3xl.
 */

/** Kepala gelap berisi satu angka utama + ubin pendukung (anak). */
export function ReportHero({ icon, label, action, children, className = "" }) {
  return (
    <Reveal className={`min-w-0 ${className}`}>
      <section className="bg-gradient-espresso relative isolate rounded-3xl p-5 text-cream shadow-card sm:p-6">
        {/* Dekorasi dipotong di lapisannya sendiri agar tooltip (i) tidak ikut terpotong. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-3xl"
        >
          <span className="absolute -right-10 -top-16 size-56 rounded-full bg-amber/30 blur-3xl" />
          <span
            className="absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage:
                "radial-gradient(rgba(250,246,240,.9) 1px, transparent 1.4px)",
              backgroundSize: "18px 18px",
            }}
          />
        </span>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-espresso-muted">
            <span className="grid size-8 place-items-center rounded-xl bg-amber/20 text-amber">
              <Icon name={icon} size={16} />
            </span>
            {label}
          </p>
          {action}
        </div>
        {children}
      </section>
    </Reveal>
  );
}

export const HeroNumber = ({ children }) => (
  <p className="mt-3 break-words font-display text-[clamp(1.9rem,8vw,2.6rem)] leading-none tabular-nums text-cream">
    {children}
  </p>
);

export const HeroChip = ({ children }) => (
  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-semibold text-espresso-muted ring-1 ring-white/10">
    {children}
  </span>
);

/** Tab laporan dengan ikon: lebih mudah dikenali daripada deretan teks. */
export function ReportTabs({ value, onChange, options, label }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white p-1.5 shadow-card ring-1 ring-line/60 sm:flex sm:flex-wrap"
    >
      {options.map(([k, text, icon]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[12.5px] font-semibold leading-tight transition focus-visible:outline-2 focus-visible:outline-amber sm:min-h-10 sm:justify-start sm:gap-2 sm:px-3.5 sm:text-[13px] ${value === k ? "bg-gradient-amber text-espresso shadow-cta" : "text-muted hover:bg-sand hover:text-espresso"}`}
        >
          <Icon name={icon} size={16} className="shrink-0" />
          <span className="min-w-0 text-left">{text}</span>
        </button>
      ))}
    </div>
  );
}

/** Tiga kesimpulan cepat berdampingan, supaya pemilik tidak perlu membaca semua grafik. */
export function Insights({ items }) {
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <ul className="mt-4 grid gap-3 sm:grid-cols-3">
      {list.map(([icon, label, value, sub]) => (
        <li key={label} className="min-w-0">
          <Reveal className="h-full min-w-0">
            <div className="flex h-full items-center gap-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-line/60">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-soft text-amber-deep">
                <Icon name={icon} size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-[11.5px] font-semibold text-muted">
                  {label}
                </p>
                <p className="truncate font-display text-base leading-tight text-espresso">
                  {value}
                </p>
                {sub && <p className="truncate text-xs text-muted">{sub}</p>}
              </div>
            </div>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

/** Bilah bertumpuk (mis. status shift). segments: [[persen, kelasWarna, judul]] */
export function StackBar({ segments, track = "bg-black/10", className = "" }) {
  return (
    <div
      className={`flex h-2.5 gap-0.5 overflow-hidden rounded-full ${track} ${className}`}
    >
      {segments.map(([pct, cls, title], i) =>
        pct > 0 ? (
          <div
            key={i}
            title={title}
            className={`${cls} first:rounded-l-full last:rounded-r-full`}
            style={{ width: `${pct}%` }}
          />
        ) : null,
      )}
    </div>
  );
}

/** Bilah progres tunggal. */
export const MiniBar = ({ pct, className = "" }) => (
  <div
    className={`h-1.5 overflow-hidden rounded-full bg-amber-soft ${className}`}
  >
    <div
      className="bg-gradient-amber h-full rounded-full"
      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
    />
  </div>
);

/** Nomor urut: juara 1 diberi warna amber. */
export const RankBadge = ({ n }) => (
  <span
    className={`grid size-8 shrink-0 place-items-center rounded-xl text-sm font-bold tabular-nums ${n === 1 ? "bg-gradient-amber text-espresso shadow-cta" : "bg-sand text-muted"}`}
  >
    {n}
  </span>
);

/** Chip kecil beriwarna, sama dengan chip di daftar gerobak. */
export function Chip({ icon, tone = "sand", children, className = "" }) {
  const tones = {
    sand: "bg-sand text-espresso",
    amber: "bg-amber-soft text-amber-deep",
    ok: "bg-emerald-soft text-emerald",
    bad: "bg-red-soft text-red",
  };
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]} ${className}`}
    >
      {icon && <Icon name={icon} size={13} className="shrink-0" />}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Kotak angka kecil di dalam kartu daftar. */
export const Metric = ({ label, value, tone = "", className = "" }) => (
  <div className={`min-w-0 rounded-xl bg-cream px-3 py-2 ${className}`}>
    <p className="text-[11px] font-semibold text-muted">{label}</p>
    <p
      className={`mt-0.5 truncate text-sm font-bold tabular-nums ${tone || "text-espresso"}`}
    >
      {value}
    </p>
  </div>
);

/** Baris daftar bergaya kartu gerobak. */
export const ListCard = ({ children, className = "" }) => (
  <li
    className={`rounded-2xl border border-line bg-white p-3.5 transition-colors hover:border-amber/40 sm:p-4 ${className}`}
  >
    {children}
  </li>
);

/** Penanda kosong yang mengarahkan, bukan hanya "tidak ada data". */
export const SoftEmpty = ({ icon = "list", title, children }) => (
  <div className="rounded-2xl border border-dashed border-line bg-cream/60 px-4 py-10 text-center">
    <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-soft text-amber-deep">
      <Icon name={icon} size={22} />
    </span>
    <p className="mt-3 font-display text-lg text-espresso">{title}</p>
    {children && (
      <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted">{children}</p>
    )}
  </div>
);

/** Rupiah bertanda: +Rp 5.000 / −Rp 5.000. Nilai kosong ditampilkan sebagai strip, bukan Rp 0. */
export const signedRupiah = (n, fmt) =>
  n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;
