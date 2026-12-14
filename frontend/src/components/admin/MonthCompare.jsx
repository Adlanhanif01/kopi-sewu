import { useState } from "react";
import Icon from "../Icon.jsx";
import { Term } from "./Hint.jsx";
import { EmptyState } from "./bits.jsx";
import { useApi } from "../../lib/useApi.js";
import { EP } from "../../lib/endpoints.js";
import {
  bulanPanjang,
  delta,
  num,
  persen,
  rupiah,
  tgl,
} from "../../lib/format.js";

const METRICS = [
  {
    key: "revenue_idr",
    icon: "wallet",
    label: "Pemasukan (omzet)",
    hint: "Total uang yang masuk dari penjualan, sebelum dikurangi modal bahan.",
    fmt: rupiah,
  },
  {
    key: "profit_idr",
    icon: "trendingUp",
    label: "Untung kotor (perkiraan)",
    hint: "Pemasukan dikurangi modal bahan (HPP). Belum termasuk sewa, gaji, dan biaya lain.",
    fmt: rupiah,
  },
  {
    key: "transactions",
    icon: "receipt",
    label: "Jumlah transaksi",
    hint: "Berapa kali pelanggan membayar. Satu struk dihitung satu transaksi.",
    fmt: num,
  },
  {
    key: "qty",
    icon: "coffee",
    label: "Cup & botol terjual",
    hint: "Total semua minuman yang terjual, baik cup maupun botol.",
    fmt: num,
  },
  {
    key: "avg_per_tx_idr",
    icon: "banknote",
    label: "Rata-rata belanja",
    hint: "Pemasukan dibagi jumlah transaksi: berapa rupiah rata-rata tiap pelanggan membayar.",
    fmt: rupiah,
  },
  {
    key: "avg_revenue_per_day_idr",
    icon: "calendar",
    label: "Pemasukan per hari buka",
    hint: "Pemasukan dibagi jumlah hari yang ada penjualannya. Paling adil untuk membandingkan jika salah satu bulan datanya belum penuh.",
    fmt: rupiah,
  },
];

function Change({ cur, prev, fmt, hasPrev }) {
  if (!hasPrev)
    return (
      <span className="text-[11.5px] text-muted">Belum ada pembanding</span>
    );
  const d = delta(cur, prev);
  if (d == null || Math.abs(d) < 0.05)
    return (
      <span className="text-[11.5px] font-semibold text-muted">
        Sama seperti bulan lalu
      </span>
    );
  const up = d > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-bold ${up ? "bg-emerald-soft text-emerald" : "bg-red-soft text-red"}`}
    >
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      {up ? "Naik" : "Turun"} {persen(Math.abs(d).toFixed(1))}%
      <span className="sr-only">, selisih {fmt(Math.abs(cur - prev))}</span>
    </span>
  );
}

function Tile({ m, cur, prev, curName, prevName, hasPrev }) {
  const a = cur[m.key];
  const b = prev[m.key];
  const max = Math.max(a, b, 1);
  const cShort = curName.slice(0, 3);
  const pShort = prevName.slice(0, 3);
  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-cream p-3 ring-1 ring-line/60 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-[11.5px] font-semibold leading-snug text-muted sm:text-xs">
          <Term hint={m.hint}>{m.label}</Term>
        </p>
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-amber-soft text-amber-deep">
          <Icon name={m.icon} size={14} />
        </span>
      </div>
      <p className="mt-1.5 break-words font-display text-[1.05rem] leading-tight tabular-nums text-espresso sm:text-xl">
        {m.fmt(a)}
      </p>
      <div className="mt-1.5">
        <Change cur={a} prev={b} fmt={m.fmt} hasPrev={hasPrev} />
      </div>
      <div className="mt-2.5 space-y-1" aria-hidden>
        <div className="flex items-center gap-1.5">
          <span className="w-7 shrink-0 text-[10px] font-semibold text-muted">
            {cShort}
          </span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white">
            <span
              className="bg-gradient-amber block h-full rounded-full"
              style={{ width: `${Math.max((a / max) * 100, 2)}%` }}
            />
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-7 shrink-0 text-[10px] font-semibold text-muted">
            {pShort}
          </span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white">
            <span
              className="block h-full rounded-full bg-[#d9c7b8]"
              style={{ width: `${Math.max((b / max) * 100, 2)}%` }}
            />
          </span>
        </div>
      </div>
      <p className="mt-2 truncate text-[11px] text-muted sm:hidden">
        {pShort}: {hasPrev ? m.fmt(b) : "—"}
      </p>
      <p className="mt-2 hidden text-[11px] text-muted sm:block">
        {curName}: {m.fmt(a)} · {prevName}: {hasPrev ? m.fmt(b) : "—"}
      </p>
    </div>
  );
}

const shortMonth = (ym) => bulanPanjang(ym).split(" ")[0];

/**
 * Perbandingan cepat: bulan terpilih vs bulan sebelumnya.
 * "Bulan ini" = bulan terbaru yang punya data (bisa diganti lewat pilihan bulan).
 */
export default function MonthCompare() {
  const [month, setMonth] = useState("");
  const res = useApi(
    `${EP.transactionsCompare}${month ? `?month=${month}` : ""}`,
  );
  const d = res.data;

  const select = d?.months?.length ? (
    <label className="relative flex w-full items-center sm:w-auto">
      <span className="sr-only">Pilih bulan</span>
      <select
        value={month || d.month}
        onChange={(e) => setMonth(e.target.value)}
        className="min-h-11 w-full appearance-none rounded-xl bg-white/10 py-2 pl-3.5 pr-9 text-sm font-semibold text-cream ring-1 ring-white/20 focus-visible:outline-2 focus-visible:outline-amber sm:w-auto"
      >
        {d.months.map((m) => (
          <option key={m} value={m} className="text-espresso">
            {bulanPanjang(m)}
          </option>
        ))}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        className="pointer-events-none absolute right-3 text-espresso-muted"
      />
    </label>
  ) : null;

  let body;
  if (res.error) {
    body = (
      <p role="alert" className="rounded-2xl bg-red-soft p-3 text-sm text-red">
        Perbandingan belum bisa dimuat: {res.error}
      </p>
    );
  } else if (!d) {
    body = (
      <div
        className="h-40 animate-pulse rounded-2xl bg-black/5"
        aria-busy="true"
        aria-label="Memuat perbandingan"
      />
    );
  } else if (!d.current) {
    body = <EmptyState>Belum ada transaksi untuk dibandingkan.</EmptyState>;
  } else {
    const { current: cur, previous: prev } = d;
    const curName = shortMonth(cur.month);
    const prevName = shortMonth(prev.month);
    const hasPrev = prev.has_data;
    const dRev = delta(cur.revenue_idr, prev.revenue_idr);
    const partial = (s) =>
      s.has_data &&
      s.last_date &&
      Number(s.last_date.slice(8)) < s.days_in_month;

    let headline;
    if (!cur.has_data)
      headline = `Belum ada transaksi di ${bulanPanjang(cur.month)}.`;
    else if (!hasPrev)
      headline = `Pemasukan ${bulanPanjang(cur.month)} sebesar ${rupiah(cur.revenue_idr)}. Belum ada data ${bulanPanjang(prev.month)} sebagai pembanding.`;
    else if (dRev == null || Math.abs(dRev) < 0.05)
      headline = `Pemasukan ${curName} hampir sama dengan ${prevName}.`;
    else
      headline = `Pemasukan ${curName} ${dRev > 0 ? "naik" : "turun"} ${persen(Math.abs(dRev).toFixed(1))}% dibanding ${prevName}, atau ${dRev > 0 ? "lebih banyak" : "lebih sedikit"} ${rupiah(Math.abs(cur.revenue_idr - prev.revenue_idr))}.`;

    const tone =
      !hasPrev || !cur.has_data || dRev == null
        ? "bg-sand text-espresso"
        : dRev < 0
          ? "bg-red-soft text-red"
          : "bg-emerald-soft text-emerald";
    body = (
      <>
        <p
          className={`rounded-2xl p-3 text-[13px] font-semibold leading-relaxed sm:p-3.5 sm:text-sm ${tone}`}
        >
          {headline}
        </p>
        {hasPrev && d.prev_is_adjacent === false && (
          <p className="mt-2 text-xs text-muted">
            Bulan sebelum {curName} belum ada datanya, jadi dibandingkan dengan{" "}
            {bulanPanjang(prev.month)} (bulan terakhir yang punya data).
          </p>
        )}
        {(partial(cur) || partial(prev)) && (
          <p className="mt-2 text-xs text-muted">
            {partial(cur) &&
              `Data ${curName} baru tercatat sampai ${tgl(cur.last_date)}. `}
            {partial(prev) &&
              `Data ${prevName} baru tercatat sampai ${tgl(prev.last_date)}. `}
            Totalnya belum satu bulan penuh, jadi lihat juga kotak “Pemasukan
            per hari buka” agar adil.
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          {METRICS.map((m) => (
            <Tile
              key={m.key}
              m={m}
              cur={cur}
              prev={prev}
              curName={curName}
              prevName={prevName}
              hasPrev={hasPrev}
            />
          ))}
        </div>
      </>
    );
  }

  return (
    <section className="mt-4 overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/60">
      <header className="bg-gradient-espresso relative isolate overflow-hidden px-4 pb-5 pt-4 text-cream sm:px-7 sm:pt-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-amber/30 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.12]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(250,246,240,.9) 1px, transparent 1.4px)",
            backgroundSize: "18px 18px",
          }}
        />
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h2 className="text-2xl leading-tight text-cream sm:text-[1.75rem]">
              Bulan ini dibanding bulan lalu
            </h2>
            <p className="mt-1.5 text-[13px] text-espresso-muted">
              Cek cepat: apakah penjualan membaik atau menurun?
            </p>
          </div>
          {select}
        </div>
      </header>
      <div className="px-3 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-4">
        <div className={res.loading && d ? "opacity-60" : ""}>{body}</div>
      </div>
    </section>
  );
}
