import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Card from "../../components/Card.jsx";
import Kpi from "../../components/Kpi.jsx";
import Icon from "../../components/Icon.jsx";
import FilterBar from "../../components/FilterBar.jsx";
import {
  AMBER,
  AMBER_LIGHT,
  C_QRIS,
  C_TUNAI,
  Delta,
  EmptyState,
  Legend,
  STATUS,
  StatusPill,
  axis,
  grid,
  th,
} from "../../components/admin/bits.jsx";
import {
  ChartTip,
  LoadState,
  PageHeader,
  Pill,
  SegTabs,
  btnGhost,
} from "../../components/ui.jsx";
import { Pager } from "./Transactions.jsx";
import { useApi } from "../../lib/useApi.js";
import { useFilters } from "../../lib/filters.jsx";
import { EP } from "../../lib/endpoints.js";
import { downloadCsv } from "../../lib/csv.js";
import {
  bulan,
  cartLabel,
  delta,
  num,
  persen,
  ringkas,
  rupiah,
  tgl,
} from "../../lib/format.js";

const TABS = [
  ["penjualan", "Penjualan"],
  ["lokasi", "Lokasi & jam ramai"],
  ["rekonsiliasi", "Rekonsiliasi"],
  ["stok", "Saran stok"],
];
const CART_COLS = [
  { label: "Gerobak", value: (c) => `${c.cart_name}` },
  { label: "Shift", value: (c) => c.total_shifts },
  { label: "Cup terjual", value: (c) => c.total_cups_sold },
  { label: "Omzet (Rp)", value: (c) => c.total_revenue_idr },
  { label: "Omzet per jam (Rp)", value: (c) => c.avg_revenue_per_hour_idr },
  {
    label: "Akurasi rekonsiliasi (%)",
    value: (c) => c.reconciliation_accuracy_pct,
  },
];
const DAY_COLS = [
  { label: "Tanggal", value: (d) => d.date },
  { label: "Transaksi", value: (d) => d.transactions },
  { label: "Cup terjual", value: (d) => d.cups_sold },
  { label: "Botol terjual", value: (d) => d.bottles_sold },
  { label: "Omzet (Rp)", value: (d) => d.revenue_idr },
  { label: "Laba kotor est. (Rp)", value: (d) => d.estimated_profit_idr },
];
const SHIFT_COLS = [
  { label: "Shift", value: (s) => s.shift_id },
  { label: "Tanggal", value: (s) => s.shift_date },
  { label: "Gerobak", value: (s) => s.cart_name },
  { label: "Lokasi", value: (s) => s.location_name },
  { label: "Cup dibawa", value: (s) => s.cup_dibawa },
  { label: "Cup sisa", value: (s) => s.cup_sisa ?? "" },
  { label: "Cup tercatat sistem", value: (s) => s.cup_tercatat_sistem },
  {
    label: "Selisih cup",
    value: (s) => (s.cup_sisa == null ? "" : s.selisih_cup),
  },
  { label: "Setoran tunai", value: (s) => s.setoran_tunai_fisik },
  { label: "Tunai sistem", value: (s) => s.expected_tunai_sistem },
  { label: "Selisih tunai", value: (s) => s.selisih_tunai_idr },
  { label: "Selisih QRIS", value: (s) => s.selisih_qris_idr },
  {
    label: "Status",
    value: (s) =>
      STATUS[s.reconciliation_status]?.[0] ?? s.reconciliation_status,
  },
];

/* ───── Penjualan ───── */
function Penjualan({ q }) {
  const sum = useApi(`${EP.summary}?${q}`);
  const menus = useApi(`${EP.topMenus}?${q}`);
  const loc = useApi(`${EP.dashLocations}?${q}`);
  const [tab, setTab] = useState("gerobak");
  const err = sum.error || menus.error || loc.error;
  if (err) return <LoadState error={err} />;
  if (!sum.data || !menus.data || !loc.data) return <LoadState />;
  const {
    kpi,
    kpi_prev: prev,
    monthly_trend: monthly,
    daily_trend: daily,
  } = sum.data;
  if (!kpi.total_transactions)
    return (
      <div className="mt-4">
        <EmptyState />
      </div>
    );
  const carts = loc.data.cart_comparison;
  const top5 = menus.data.menus.slice(0, 5);
  const days = Math.max(kpi.active_days, 1);
  const mom =
    monthly.length > 1
      ? delta(monthly.at(-1).revenue_idr, monthly.at(-2).revenue_idr)
      : null;
  const dailyRows = daily.slice(-14).reverse();
  const tot = carts.reduce(
    (a, c) => ({
      shifts: a.shifts + c.total_shifts,
      cups: a.cups + c.total_cups_sold,
      rev: a.rev + c.total_revenue_idr,
    }),
    { shifts: 0, cups: 0, rev: 0 },
  );
  const cats = menus.data.category_summary;

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          accent
          icon="wallet"
          label="Total pendapatan"
          value={rupiah(kpi.total_revenue_idr)}
          hint={
            <Delta
              value={delta(kpi.total_revenue_idr, prev?.total_revenue_idr)}
            />
          }
        />
        <Kpi
          icon="coffee"
          label="Total cup terjual"
          value={`${num(kpi.total_cups_sold)} Cup`}
          hint={`Rata-rata ${num(Math.round(kpi.total_cups_sold / days))} cup/hari`}
          hintClass="text-muted"
        />
        <Kpi
          icon="qr"
          label="Metode pembayaran"
          value={`${persen(kpi.qris_share_pct)}% QRIS`}
          hint={`${persen(kpi.cash_share_pct)}% Tunai • ${num(kpi.unknown_payment_transactions)} tanpa metode`}
          hintClass="text-muted"
        >
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/10"
            role="img"
            aria-label={`QRIS ${persen(kpi.qris_share_pct)} persen`}
          >
            <div
              className="bg-gradient-amber h-full"
              style={{ width: `${kpi.qris_share_pct}%` }}
            />
          </div>
        </Kpi>
        <Kpi
          icon="receipt"
          label="Rata-rata transaksi"
          value={rupiah(kpi.avg_order_value_idr)}
          hint={`${num(kpi.total_transactions)} transaksi`}
          hintClass="text-muted"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card
          title="Tren pendapatan bulanan"
          subtitle={`${bulan(monthly[0].month)} – ${bulan(monthly.at(-1).month)} ${monthly.at(-1).month.slice(0, 4)}`}
          action={
            mom != null && (
              <Pill tone={mom >= 0 ? "ok" : "bad"}>
                {mom >= 0 ? "+" : ""}
                {persen(mom.toFixed(1))}% MoM
              </Pill>
            )
          }
        >
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart
                data={monthly.map((m) => ({
                  name: bulan(m.month),
                  v: m.revenue_idr,
                }))}
                margin={{ left: -8, right: 4, top: 6 }}
              >
                <CartesianGrid {...grid} />
                <XAxis dataKey="name" fontSize={12} {...axis} />
                <YAxis
                  tickFormatter={ringkas}
                  fontSize={11}
                  width={44}
                  {...axis}
                />
                <Tooltip
                  cursor={{ fill: "#fdebd7" }}
                  content={
                    <ChartTip format={(v, l) => `${l} · ${rupiah(v)}`} />
                  }
                />
                <Bar dataKey="v" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {monthly.map((m, i) => (
                    <Cell
                      key={m.month}
                      fill={i === monthly.length - 1 ? AMBER : AMBER_LIGHT}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {monthly.at(-1).days < 28 && (
            <p className="mt-1 text-[11px] text-muted">
              Bulan terakhir baru {monthly.at(-1).days} hari data pada periode
              ini.
            </p>
          )}
        </Card>
        <Card
          title="Top 5 menu terlaris"
          subtitle="Urut jumlah terjual • persen = kontribusi omzet"
        >
          <ol className="space-y-4">
            {top5.map((m, i) => (
              <li key={m.menu_id}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate font-semibold text-espresso">
                    {i + 1}. {m.menu_name}
                  </span>
                  <span className="shrink-0 text-xs text-muted">
                    {num(m.qty_sold)} {m.unit_type} ·{" "}
                    <b className="text-espresso">
                      {persen(m.revenue_share_pct)}%
                    </b>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-amber-soft">
                  <div
                    className="bg-gradient-amber h-full rounded-full"
                    style={{
                      width: `${(m.qty_sold / (top5[0].qty_sold || 1)) * 100}%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card
        title="Kontribusi kategori"
        subtitle="Omzet, laba, dan porsi per kategori"
        className="mt-4"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {cats.map((c) => (
            <div key={c.category} className="rounded-2xl bg-cream p-4">
              <p className="text-xs font-semibold text-muted">{c.category}</p>
              <p className="mt-1 font-display text-xl text-espresso">
                {rupiah(c.total_revenue_idr)}
              </p>
              <p className="text-[11px] text-muted">
                {persen(c.revenue_share_pct)}% omzet · {num(c.qty_sold)} terjual
                · laba {ringkas(c.estimated_profit_idr)}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Tabel rekapitulasi"
        subtitle={
          tab === "gerobak"
            ? "Per unit gerobak pada periode terpilih"
            : "14 hari terakhir pada periode"
        }
        className="mt-4"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SegTabs
              value={tab}
              onChange={setTab}
              label="Jenis rekap"
              options={[
                ["gerobak", "Per gerobak"],
                ["harian", "Harian"],
              ]}
            />
            <button
              onClick={() =>
                tab === "gerobak"
                  ? downloadCsv("rekap-per-gerobak.csv", CART_COLS, carts)
                  : downloadCsv("rekap-harian.csv", DAY_COLS, daily)
              }
              className={btnGhost}
            >
              <Icon name="download" size={14} /> Ekspor CSV
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          {tab === "gerobak" ? (
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="bg-cream text-muted">
                  <th className={`${th} text-left`}>GEROBAK</th>
                  {[
                    "SHIFT",
                    "CUP TERJUAL",
                    "OMZET",
                    "OMZET / JAM",
                    "AKURASI REKONSILIASI",
                  ].map((h) => (
                    <th key={h} className={`${th} text-right`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {carts.map((c) => (
                  <tr key={c.cart_id} className="border-t border-line">
                    <td className="px-3 py-3 font-semibold">
                      {cartLabel(c.cart_id)}{" "}
                      <span className="font-normal text-muted">
                        · {c.staff_alias}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {num(c.total_shifts)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {num(c.total_cups_sold)}
                    </td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums">
                      {rupiah(c.total_revenue_idr)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted">
                      {rupiah(c.avg_revenue_per_hour_idr)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {persen(c.reconciliation_accuracy_pct)}%
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-black/10 font-bold">
                  <td className="px-3 py-3">Total</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {num(tot.shifts)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {num(tot.cups)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {rupiah(tot.rev)}
                  </td>
                  <td className="px-3 py-3 text-right text-muted">—</td>
                  <td className="px-3 py-3 text-right text-muted">—</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="bg-cream text-muted">
                  <th className={`${th} text-left`}>TANGGAL</th>
                  {["TRANSAKSI", "CUP", "BOTOL", "OMZET"].map((h) => (
                    <th key={h} className={`${th} text-right`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dailyRows.map((d) => (
                  <tr key={d.date} className="border-t border-line">
                    <td className="px-3 py-3">
                      {tgl(d.date)}{" "}
                      <span className="text-xs text-muted">{d.weather}</span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {num(d.transactions)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {num(d.cups_sold)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {num(d.bottles_sold)}
                    </td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums">
                      {rupiah(d.revenue_idr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </>
  );
}

/* ───── Lokasi & jam ramai ───── */
function heat(v, mx) {
  if (!v) return { background: "#f3ece1" };
  const t = Math.min(1, v / mx);
  // satu hue (amber), terang → gelap
  return {
    background: `rgba(230,126,34,${0.15 + t * 0.85})`,
    color: t > 0.6 ? "#fff" : "#3e2723",
  };
}
function Lokasi({ q }) {
  const loc = useApi(`${EP.dashLocations}?${q}`);
  const peak = useApi(`${EP.peakHours}?${q}`);
  const [dt, setDt] = useState("weekday");
  const err = loc.error || peak.error;
  const grid2 = useMemo(() => {
    if (!peak.data) return null;
    const rows = peak.data.heatmap.filter((r) => r.day_type === dt);
    const hours = [...new Set(rows.map((r) => r.hour))].sort((a, b) => a - b);
    const locs = [
      ...new Map(rows.map((r) => [r.location_id, r.location_name])).entries(),
    ];
    const map = Object.fromEntries(
      rows.map((r) => [
        `${r.location_id}|${r.hour}`,
        r.avg_cups_per_shift_hour,
      ]),
    );
    return {
      hours,
      locs,
      map,
      mx: Math.max(1, ...rows.map((r) => r.avg_cups_per_shift_hour)),
    };
  }, [peak.data, dt]);
  if (err) return <LoadState error={err} />;
  if (!loc.data || !grid2) return <LoadState />;
  const L = loc.data.location_ranking;
  if (!L.some((l) => l.total_revenue_idr))
    return (
      <div className="mt-4">
        <EmptyState />
      </div>
    );
  const top = peak.data.top_peak_hours_by_location.filter(
    (t) => t.day_type === dt,
  );
  return (
    <>
      <Card
        className="mt-4"
        title="Ranking lokasi"
        subtitle="Diurutkan omzet • omzet per jam operasional (weekday vs weekend)"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="bg-cream text-muted">
                <th className={`${th} text-left`}>LOKASI</th>
                {[
                  "SHIFT",
                  "JAM",
                  "OMZET",
                  "PORSI",
                  "OMZET/JAM",
                  "WEEKDAY/JAM",
                  "WEEKEND/JAM",
                ].map((h) => (
                  <th key={h} className={`${th} text-right`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {L.map((l, i) => (
                <tr key={l.location_id} className="border-t border-line">
                  <td className="px-3 py-3">
                    <p className="font-semibold text-espresso">
                      {i + 1}. {l.location_name}
                    </p>
                    <p className="text-[11px] text-muted">{l.area}</p>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {num(l.total_shifts)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {num(Math.round(l.total_active_hours))}
                  </td>
                  <td className="px-3 py-3 text-right font-bold tabular-nums">
                    {rupiah(l.total_revenue_idr)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {persen(l.rev_share_pct)}%
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {rupiah(l.revenue_per_hour_idr)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-muted">
                    {rupiah(l.weekday_rev_per_hour_idr)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-muted">
                    {rupiah(l.weekend_rev_per_hour_idr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card
        className="mt-4"
        title="Peta panas jam ramai"
        subtitle="Rata-rata cup terjual per jam operasional • makin pekat makin ramai"
        action={
          <SegTabs
            value={dt}
            onChange={setDt}
            label="Tipe hari"
            options={[
              ["weekday", "Hari kerja"],
              ["weekend", "Akhir pekan"],
            ]}
          />
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0.5 text-[11px]">
            <thead>
              <tr>
                <th className="w-44 text-left font-semibold text-muted">
                  Lokasi
                </th>
                {grid2.hours.map((h) => (
                  <th key={h} className="font-semibold text-muted">
                    {String(h).padStart(2, "0")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid2.locs.map(([id, name]) => (
                <tr key={id}>
                  <td className="truncate pr-2 text-xs font-semibold text-espresso">
                    {name.replace(/\(.*\)/, "").trim()}
                  </td>
                  {grid2.hours.map((h) => {
                    const v = grid2.map[`${id}|${h}`];
                    return (
                      <td
                        key={h}
                        title={`${name} · ${String(h).padStart(2, "0")}:00 · ${v ?? "–"} cup/jam`}
                        className="h-8 rounded text-center font-semibold tabular-nums"
                        style={heat(v, grid2.mx)}
                      >
                        {v ? v.toFixed(0) : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-3 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {top.map((t) => (
            <li key={t.location_id} className="rounded-xl bg-cream px-3 py-2">
              <b className="text-espresso">
                {t.location_name.replace(/\(.*\)/, "").trim()}
              </b>
              <br />
              <span className="text-muted">
                Puncak:{" "}
                {t.peak_hours
                  .map((p) => `${p.label} (${p.avg_cups_per_hour})`)
                  .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/* ───── Rekonsiliasi ───── */
function Rekonsiliasi({ f }) {
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("date_desc");
  const [page, setPage] = useState(1);
  const res = useApi(
    `${EP.reconciliation}?${f.qs({ status, sort, page, limit: 20 })}`,
  );
  const [busyExport, setBusyExport] = useState(false);
  const d = res.data;
  if (res.error) return <LoadState error={res.error} />;
  if (!d) return <LoadState />;
  const s = d.summary;
  const pick = (k) => {
    setStatus(status === k ? "" : k);
    setPage(1);
  };
  const exportAll = async () => {
    setBusyExport(true);
    try {
      const all = await (
        await import("../../lib/api.js")
      ).api(
        `${EP.reconciliation}?${f.qs({ status, sort, page: 1, limit: 200 })}`,
      );
      downloadCsv("rekonsiliasi-shift.csv", SHIFT_COLS, all.shift_details);
    } finally {
      setBusyExport(false);
    }
  };
  const cards = [
    ["cocok", s.matched_shifts],
    ["perlu_cek", s.perlu_cek_shifts],
    ["selisih_tinggi", s.high_discrepancy_shifts],
    ["data_tidak_lengkap", s.incomplete_shifts],
  ];
  const adopt = d.payment_adoption_by_location;
  return (
    <>
      <Card
        className="mt-4"
        title="Status rekonsiliasi shift"
        subtitle={`${num(s.total_shifts)} shift • selisih ${num(s.total_cup_diff)} cup • selisih kas bersih ${rupiah(s.net_cash_diff_idr)} (mutlak ${rupiah(s.total_abs_cash_diff_idr)}) • klik kartu untuk memfilter`}
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map(([k, v]) => (
            <button
              key={k}
              onClick={() => pick(k)}
              aria-pressed={status === k}
              className={`rounded-2xl p-4 text-left transition-shadow focus-visible:outline-2 focus-visible:outline-amber ${status === k ? "bg-amber-soft ring-2 ring-amber" : "bg-cream hover:shadow-card"}`}
            >
              <StatusPill s={k} />
              <p className="mt-3 font-display text-2xl text-espresso">
                {num(v)}
              </p>
              <p className="text-xs text-muted">
                shift
                {s.total_shifts
                  ? ` · ${persen(((v / s.total_shifts) * 100).toFixed(1))}%`
                  : ""}
              </p>
            </button>
          ))}
        </div>
        {s.running_shifts > 0 && (
          <p className="mt-3 text-xs text-muted">
            {s.running_shifts} shift sedang berjalan (belum ditutup) tidak
            dihitung sebagai selisih.
          </p>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card
          title="Status per gerobak"
          subtitle="Jumlah shift menurut hasil rekonsiliasi"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="bg-cream text-muted">
                  <th className={`${th} text-left`}>GEROBAK</th>
                  {["COCOK", "CEK", "TINGGI", "KOSONG", "CUP"].map((h) => (
                    <th key={h} className={`${th} text-right`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.by_cart.map((c) => (
                  <tr key={c.cart_id} className="border-t border-line">
                    <td className="px-3 py-2.5 font-semibold">
                      {cartLabel(c.cart_id)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.cocok}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.perlu_cek}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-bold tabular-nums ${c.selisih_tinggi ? "text-red" : ""}`}
                    >
                      {c.selisih_tinggi}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted">
                      {c.data_tidak_lengkap}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.total_cup_diff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card
          title="Adopsi QRIS per lokasi"
          subtitle="Porsi transaksi QRIS vs tunai"
        >
          <Legend
            items={[
              [C_QRIS, "QRIS"],
              [C_TUNAI, "Tunai"],
            ]}
          />
          {adopt.length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="space-y-2.5">
              {adopt.map((a) => (
                <li key={a.location_id}>
                  <div className="flex justify-between text-xs">
                    <span className="truncate font-semibold text-espresso">
                      {a.location_name.replace(/\(.*\)/, "").trim()}
                    </span>
                    <span className="tabular-nums text-muted">
                      {persen(a.qris_pct)}% / {persen(a.tunai_pct)}%
                    </span>
                  </div>
                  <div
                    className="mt-1 flex h-2.5 gap-0.5 overflow-hidden rounded-full"
                    role="img"
                    aria-label={`QRIS ${a.qris_pct} persen`}
                  >
                    <div
                      style={{ width: `${a.qris_pct}%`, background: C_QRIS }}
                    />
                    <div
                      style={{ width: `${a.tunai_pct}%`, background: C_TUNAI }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        className="mt-4"
        title="Detail shift"
        subtitle={`${num(d.pagination.total)} shift${status ? ` berstatus ${STATUS[status][0].toLowerCase()}` : ""} • sisa cup dihitung otomatis dari transaksi, cek stok fisik saat gerobak kembali`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Urutan"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="min-h-9 rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-espresso"
            >
              <option value="date_desc">Terbaru</option>
              <option value="date_asc">Terlama</option>
              <option value="cup_diff">Selisih cup terbesar</option>
              <option value="cash_diff">Selisih kas terbesar</option>
            </select>
            {status && (
              <button className={btnGhost} onClick={() => setStatus("")}>
                Hapus filter
              </button>
            )}
            <button
              className={btnGhost}
              onClick={exportAll}
              disabled={busyExport || !d.pagination.total}
            >
              <Icon name="download" size={14} />{" "}
              {busyExport ? "…" : "Ekspor CSV"}
            </button>
          </div>
        }
      >
        {!d.shift_details.length ? (
          <EmptyState />
        ) : (
          <div className={`overflow-x-auto ${res.loading ? "opacity-60" : ""}`}>
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="bg-cream text-muted">
                  <th className={`${th} text-left`}>SHIFT</th>
                  <th className={`${th} text-left`}>GEROBAK / LOKASI</th>
                  {[
                    "CUP TERPAKAI",
                    "CUP SISTEM",
                    "SELISIH CUP",
                    "SETORAN TUNAI",
                    "SELISIH TUNAI",
                  ].map((h) => (
                    <th key={h} className={`${th} text-right`}>
                      {h}
                    </th>
                  ))}
                  <th className={`${th} text-left`}>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {d.shift_details.map((r) => (
                  <tr key={r.shift_id} className="border-t border-line">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold tabular-nums">
                        {tgl(r.shift_date)}
                      </p>
                      <p className="text-[11px] text-muted">
                        {r.start_hm}–{r.end_hm ?? "…"} · {r.weather}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold">{cartLabel(r.cart_id)}</p>
                      <p className="max-w-52 truncate text-[11px] text-muted">
                        {r.location_name}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.cup_sisa == null ? "—" : r.cup_terpakai_fisik}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.cup_tercatat_sistem}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-bold tabular-nums ${r.cup_sisa != null && r.selisih_cup !== 0 ? "text-red" : "text-muted"}`}
                    >
                      {r.cup_sisa == null
                        ? "—"
                        : `${r.selisih_cup > 0 ? "+" : ""}${r.selisih_cup}`}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.setoran_tunai_fisik == null
                        ? "—"
                        : rupiah(r.setoran_tunai_fisik)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right tabular-nums ${Math.abs(r.selisih_tunai_idr) > 5000 ? "font-bold text-red" : "text-muted"}`}
                    >
                      {r.selisih_tunai_idr > 0 ? "+" : ""}
                      {rupiah(r.selisih_tunai_idr)}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill s={r.reconciliation_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager p={d.pagination} onPage={setPage} />
        {s.total_unknown_payment_idr > 0 && (
          <p className="mt-3 rounded-xl bg-amber-soft p-2.5 text-[11px] text-espresso">
            Transaksi tanpa metode bayar senilai{" "}
            <b>{rupiah(s.total_unknown_payment_idr)}</b> ikut menyebabkan
            selisih kas semu pada shift terkait.
          </p>
        )}
      </Card>
    </>
  );
}

/* ───── Saran stok ───── */
function Stok({ q }) {
  const res = useApi(`${EP.stockAdvice}?${q}`);
  if (res.error) return <LoadState error={res.error} />;
  if (!res.data) return <LoadState />;
  const a = res.data.advice;
  if (!a.length)
    return (
      <div className="mt-4">
        <EmptyState />
      </div>
    );
  return (
    <Card
      className="mt-4"
      title="Saran stok cup per shift"
      subtitle={res.data.method}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="bg-cream text-muted">
              <th className={`${th} text-left`}>GEROBAK</th>
              <th className={`${th} text-left`}>HARI</th>
              {[
                "SHIFT",
                "RATA2 DIBAWA",
                "RATA2 TERJUAL",
                "SISA",
                "HABIS",
                "SARAN STOK",
              ].map((h) => (
                <th key={h} className={`${th} text-right`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {a.map((r) => (
              <tr
                key={`${r.cart_id}${r.day_type}`}
                className="border-t border-line"
              >
                <td className="px-3 py-2.5 font-semibold">
                  {cartLabel(r.cart_id)}
                </td>
                <td className="px-3 py-2.5 text-muted">
                  {r.day_type === "weekday" ? "Hari kerja" : "Akhir pekan"}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {num(r.shifts)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {r.avg_dibawa}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {r.avg_terjual}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {persen(r.avg_waste_pct)}%
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {r.shifts_habis}×
                </td>
                <td className="px-3 py-2.5 text-right">
                  <b className="tabular-nums text-espresso">
                    {r.recommended_stock} cup
                  </b>
                  {r.gap_vs_current > 5 && (
                    <p className="text-[11px] text-emerald">
                      hemat ±{r.gap_vs_current} cup
                    </p>
                  )}
                  {r.gap_vs_current < -5 && (
                    <p className="text-[11px] text-red">
                      kurang ±{-r.gap_vs_current} cup
                    </p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function Reports() {
  const f = useFilters();
  const [sp, setSp] = useSearchParams();
  const tab = TABS.some(([k]) => k === sp.get("tab"))
    ? sp.get("tab")
    : "penjualan";
  const q = f.ready ? f.qs() : null;
  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        eyebrow="OPERASIONAL / LAPORAN"
        title="Rekap performa, baca peluang."
        subtitle={
          f.start
            ? `Periode ${tgl(f.start)} s.d. ${tgl(f.end)} • ${f.cart === "ALL" ? "Semua gerobak" : cartLabel(f.cart)}`
            : "Memuat…"
        }
        right={<Pill tone="warn">Data Simulasi Capstone (Agt–Okt 2026)</Pill>}
      />
      <FilterBar />
      <div className="mt-4 overflow-x-auto">
        <SegTabs
          value={tab}
          onChange={(k) => setSp({ tab: k }, { replace: true })}
          options={TABS}
          label="Jenis laporan"
        />
      </div>
      {f.error ? (
        <LoadState error={f.error} />
      ) : !q ? (
        <LoadState />
      ) : (
        <>
          {tab === "penjualan" && <Penjualan q={q} />}
          {tab === "lokasi" && <Lokasi q={q} />}
          {tab === "rekonsiliasi" && <Rekonsiliasi f={f} />}
          {tab === "stok" && <Stok q={q} />}
        </>
      )}
    </div>
  );
}
