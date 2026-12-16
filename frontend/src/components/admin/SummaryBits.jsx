import Halus from "../Halus.jsx";
import Icon from "../Icon.jsx";
import Reveal from "../Reveal.jsx";
import { Term } from "./Hint.jsx";
import { num, persen } from "../../lib/format.js";

/**
 * Potongan tampilan khusus halaman Ringkasan admin.
 * Gaya mengikuti kartu "Kelola gerobak" & "Akun staf": kepala espresso gelap,
 * ubin kaca transparan, chip bulat, sudut rounded-3xl.
 */

/** Judul bagian kecil supaya halaman panjang terasa terbagi, bukan satu tumpukan kartu. */
export function SectionTitle({ icon, title, hint }) {
  return (
    <div className="mb-3 mt-8 flex items-center gap-2.5 first:mt-0">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-amber-soft text-amber-deep">
        <Icon name={icon} size={15} />
      </span>
      <h2 className="font-display text-lg leading-none text-espresso sm:text-xl">
        {title}
      </h2>
      {hint && (
        <span className="hidden truncate text-xs text-muted sm:inline">
          {hint}
        </span>
      )}
      <span aria-hidden className="h-px min-w-6 flex-1 bg-line" />
    </div>
  );
}

/** Perubahan vs periode sebelumnya, versi terang untuk latar gelap. */
export function DeltaChip({ value, label = "vs periode lalu" }) {
  if (value == null)
    return (
      <span className="text-[11.5px] text-espresso-muted">
        Tanpa periode pembanding
      </span>
    );
  const up = value >= 0;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px]">
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold tabular-nums ${up ? "bg-emerald/20 text-[#7be3a6]" : "bg-red/25 text-[#ffa79c]"}`}
      >
        {up ? "▲" : "▼"} {persen(Math.abs(value).toFixed(1))}%
      </span>
      {label && <span className="text-espresso-muted">{label}</span>}
    </span>
  );
}

export function GlassStat({ icon, label, value, sub, className = "" }) {
  return (
    <div
      className={`min-w-0 rounded-2xl bg-white/[0.07] p-3 ring-1 ring-white/10 ${className}`}
    >
      <div className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-amber/20 text-amber">
          <Icon name={icon} size={14} />
        </span>
        <p className="min-w-0 text-[11.5px] font-semibold text-espresso-muted">
          {label}
        </p>
      </div>
      <p className="mt-2 break-words font-display text-[1.15rem] leading-tight tabular-nums text-cream sm:text-xl">
        <Halus>{value}</Halus>
      </p>
      {sub && (
        <div className="mt-1 text-[11.5px] leading-snug text-espresso-muted">
          {sub}
        </div>
      )}
    </div>
  );
}

/**
 * Kartu utama: satu angka besar (pemasukan) + tiga angka pendukung.
 * Mata langsung tahu "mana yang penting" tanpa membaca lima kotak yang sama besar.
 */
export function HeroSummary({
  revenue,
  revenueDelta,
  marginPct,
  profit,
  profitDelta,
  transactions,
  avgOrder,
  cups,
  bottles,
  periodLabel,
}) {
  return (
    <Reveal className="min-w-0">
      <section className="bg-gradient-espresso relative isolate h-full rounded-3xl p-5 text-cream shadow-card sm:p-6">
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
              <Icon name="wallet" size={16} />
            </span>
            <Term hint="Total uang yang masuk dari penjualan, sebelum dikurangi modal bahan.">
              Pemasukan (omzet)
            </Term>
          </p>
          {periodLabel && (
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-semibold text-espresso-muted ring-1 ring-white/10">
              {periodLabel}
            </span>
          )}
        </div>

        <p className="mt-3 break-words font-display text-[clamp(1.9rem,8vw,2.6rem)] leading-none tabular-nums text-cream">
          <Halus>{revenue}</Halus>
        </p>
        <div className="mt-2.5">
          <DeltaChip value={revenueDelta} />
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <GlassStat
            className="col-span-2 sm:col-span-1"
            icon="trendingUp"
            label={
              <Term hint="Pemasukan dikurangi modal bahan (HPP). Belum termasuk sewa, gaji, dan biaya lain.">
                Untung kotor
              </Term>
            }
            value={profit}
            sub={
              <>
                <span>{persen(marginPct)}% dari pemasukan</span>
                {profitDelta != null && (
                  <div className="mt-1">
                    <DeltaChip value={profitDelta} label="" />
                  </div>
                )}
              </>
            }
          />
          <GlassStat
            icon="receipt"
            label={
              <Term hint="Berapa kali pelanggan membayar. Satu struk dihitung satu transaksi.">
                Transaksi
              </Term>
            }
            value={num(transactions)}
            sub={`${avgOrder} / transaksi`}
          />
          <GlassStat
            icon="coffee"
            label="Cup terjual"
            value={`${num(cups)} cup`}
            sub={`+ ${num(bottles)} botol`}
          />
        </dl>
      </section>
    </Reveal>
  );
}

/** Satu baris peringatan: hijau bila aman, merah bila ada shift bermasalah. Dibungkus ShiftPanel agar bisa diketuk. */
export function AttentionStrip({ shifts, cups }) {
  const bad = shifts > 0;
  return (
    <div
      className={`flex h-full items-center gap-3 rounded-3xl p-4 text-left shadow-card ring-1 transition-shadow hover:shadow-float ${bad ? "bg-red-soft ring-red/25" : "bg-emerald-soft ring-emerald/25"}`}
    >
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-2xl text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)] ${bad ? "bg-red" : "bg-emerald"}`}
      >
        <Icon name={bad ? "alert" : "checkCircle"} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-semibold text-muted">
          <Term hint="Sesi jualan (shift) satu gerobak dalam sehari yang jumlah cup atau uang setorannya tidak cocok dengan catatan penjualan. Sebaiknya dicek ke staf.">
            Perlu perhatian
          </Term>
        </p>
        <p
          className={`font-display text-lg leading-tight ${bad ? "text-red" : "text-emerald"}`}
        >
          {bad ? `${num(shifts)} shift selisih tinggi` : "Semua catatan cocok"}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {bad
            ? `${num(cups)} cup selisih • ketuk untuk lihat daftar`
            : "Tidak ada shift yang perlu dicek"}
        </p>
      </div>
      <Icon
        name="arrowRight"
        size={18}
        className={bad ? "text-red" : "text-emerald"}
      />
    </div>
  );
}

/** Tiga kesimpulan cepat dari data yang sudah ada, agar pemilik tidak perlu membaca semua grafik. */
export function Highlights({ items }) {
  return (
    <Reveal className="min-w-0" delay={60}>
      <section className="h-full rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/60">
        <p className="mb-2.5 flex items-center gap-2 font-display text-base text-espresso">
          <Icon name="sparkles" size={16} className="text-amber" />
          Sorotan periode ini
        </p>
        <ul className="space-y-2">
          {items.map(([icon, label, value, sub]) => (
            <li
              key={label}
              className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2.5"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-soft text-amber-deep">
                <Icon name={icon} size={16} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-muted">{label}</p>
                <p className="truncate text-sm font-bold text-espresso">
                  <Halus>{value}</Halus>
                  {sub && (
                    <span className="ml-1.5 text-xs font-medium text-muted">
                      {sub}
                    </span>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </Reveal>
  );
}
