import Icon from "./Icon.jsx";

const TONES = {
  ok: "bg-emerald-soft text-emerald",
  warn: "bg-amber-soft text-amber-deep",
  bad: "bg-red-soft text-red",
  muted: "bg-sand text-muted",
  dark: "bg-espresso text-cream",
};

export function Pill({ tone = "muted", children, className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** `eyebrow` tetap diterima agar halaman lama tidak error, tetapi tidak ditampilkan: menu sudah menunjukkan lokasi. */
export function PageHeader({ title, subtitle, right }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-[1.6rem] leading-[1.15] tracking-tight text-espresso text-balance sm:text-[2rem] lg:text-[2.35rem]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {subtitle}
          </p>
        )}
      </div>
      {right}
    </header>
  );
}

/** Pesan seragam untuk memuat / gagal memuat. */
export function LoadState({ error }) {
  if (error)
    return (
      <p
        role="alert"
        className="m-2 flex items-start gap-2 rounded-2xl bg-red-soft p-4 text-sm text-red"
      >
        <Icon name="alert" size={18} className="mt-0.5" />
        <span>Gagal memuat data: {error}. Pastikan backend berjalan.</span>
      </p>
    );
  return (
    <div className="space-y-3 p-2" aria-busy="true" aria-label="Memuat data">
      <div className="h-8 w-2/3 animate-pulse rounded-xl bg-black/5" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-black/5" />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-2xl bg-black/5" />
    </div>
  );
}

/** Tooltip chart bergaya espresso. `format(value, label)` mengembalikan teks. */
export function ChartTip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg bg-espresso px-2.5 py-1.5 text-[11px] font-semibold text-cream shadow-float">
      {format
        ? format(payload[0].value, label)
        : `${label} · ${payload[0].value}`}
    </div>
  );
}

export const SegTabs = ({
  value,
  onChange,
  options,
  label,
  className = "",
  stack = false,
}) => (
  <div
    className={`${stack ? "grid grid-cols-2 gap-1 sm:flex sm:gap-0" : "flex"} rounded-xl bg-sand p-1 text-xs font-semibold ${className}`}
    role="group"
    aria-label={label}
  >
    {options.map(([k, text]) => (
      <button
        key={k}
        type="button"
        onClick={() => onChange(k)}
        aria-pressed={value === k}
        className={`min-h-9 min-w-0 flex-1 rounded-lg px-3 py-1.5 transition-colors sm:flex-none focus-visible:outline-2 focus-visible:outline-amber ${value === k ? "bg-white text-espresso shadow-card" : "text-muted"}`}
      >
        {text}
      </button>
    ))}
  </div>
);

/** Tombol utama. Saat nonaktif jadi abu-krem yang jelas, bukan oranye pudar. */
export const btnPrimary =
  "bg-gradient-amber inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-espresso shadow-cta transition enabled:hover:brightness-105 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-none disabled:bg-sand disabled:text-muted disabled:shadow-none disabled:ring-1 disabled:ring-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber";

export const btnGhost =
  "inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-espresso transition-colors hover:bg-sand disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-amber";
