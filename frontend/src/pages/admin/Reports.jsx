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
import Icon from "../../components/Icon.jsx";
import FilterBar from "../../components/FilterBar.jsx";
import {
  AMBER,
  AMBER_LIGHT,
  C_QRIS,
  C_TUNAI,
  EmptyState,
  Legend,
  STATUS,
  StatusPill,
  axis,
  grid,
} from "../../components/admin/bits.jsx";
import { Term } from "../../components/admin/Hint.jsx";
import { DeltaChip, GlassStat } from "../../components/admin/SummaryBits.jsx";
import {
  Chip,
  HeroChip,
  HeroNumber,
  Insights,
  ListCard,
  Metric,
  MiniBar,
  RankBadge,
  ReportHero,
  ReportTabs,
  SoftEmpty,
  StackBar,
  signedRupiah,
} from "../../components/admin/ReportBits.jsx";
import { badgeStyle } from "../../components/admin/avatars.js";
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
  ["penjualan", "Penjualan", "wallet"],
  ["lokasi", "Lokasi & jam ramai", "pin"],
  ["rekonsiliasi", "Rekonsiliasi", "checkCircle"],
  ["stok", "Saran stok", "coffee"],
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
  { label: "Setoran tunai", value: (s) => s.setoran_tunai_fisik ?? "" },
  { label: "Tunai sistem", value: (s) => s.expected_tunai_sistem },
  { label: "Selisih tunai", value: (s) => s.selisih_tunai_idr ?? "" },
  { label: "Selisih QRIS", value: (s) => s.selisih_qris_idr ?? "" },
  {
    label: "Status",
    value: (s) =>
      STATUS[s.reconciliation_status]?.[0] ?? s.reconciliation_status,
  },
];

const shortLoc = (name = "") => name.replace(/\(.*\)/, "").trim();
const cartBadge = (id) => badgeStyle(id === "CRT-00" ? "tetap" : "mangkal");
const CartBadge = ({ id }) => (
  <span
    aria-hidden="true"
    style={cartBadge(id)}
    className="grid size-11 shrink-0 place-items-center rounded-2xl font-display text-sm text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)]"
  >
    {id === "CRT-00" ? <Icon name="store" size={20} /> : cartLabel(id)}
  </span>
);
/** Tanggal terakhir (YYYY-MM-DD) pada bulan "YYYY-MM". */
const lastDayOf = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const accTone = (p) => (p >= 90 ? "ok" : p >= 70 ? "amber" : "bad");

/* ───── Penjualan ───── */
function Penjualan({ q, start, end }) {
  const sum = useApi(`${EP.summary}?${q}`);
  const menus = useApi(`${EP.topMenus}?${q}`);
  const loc = useApi(`${EP.dashLocations}?${q}`);
  const [tab, setTab] = useState("gerobak");
  const [allDays, setAllDays] = useState(false);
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
  const lastMonth = monthly.at(-1);
  // Bulan terakhir "berjalan" bila periode berakhir sebelum akhir bulan itu: tidak adil dibanding bulan penuh.
  const partial = end < lastDayOf(lastMonth.month);
  const mom =
    monthly.length > 1 && !partial
      ? delta(lastMonth.revenue_idr, monthly.at(-2).revenue_idr)
      : null;
  const dailyRows = daily.slice(-14).reverse();
  const shownDays = allDays ? dailyRows : dailyRows.slice(0, 7);
  const maxDay = Math.max(1, ...dailyRows.map((d) => d.revenue_idr));
  const tot = carts.reduce(
    (a, c) => ({
      shifts: a.shifts + c.total_shifts,
      cups: a.cups + c.total_cups_sold,
      rev: a.rev + c.total_revenue_idr,
    }),
    { shifts: 0, cups: 0, rev: 0 },
  );
  const maxCart = Math.max(1, ...carts.map((c) => c.total_revenue_idr));
  const cats = menus.data.category_summary;
  const bestCart = [...carts].sort(
    (a, b) => b.total_revenue_idr - a.total_revenue_idr,
  )[0];
  const bestDay = [...daily].sort((a, b) => b.revenue_idr - a.revenue_idr)[0];
  const revDelta = delta(kpi.total_revenue_idr, prev?.total_revenue_idr);

  return (
    <>
      <ReportHero
        className="mt-4"
        icon="wallet"
        label={
          <Term hint="Total uang yang masuk dari penjualan pada periode terpilih, sebelum dikurangi modal bahan.">
            Total pendapatan
          </Term>
        }
        action={
          <HeroChip>
            {tgl(start, false)} – {tgl(end)}
          </HeroChip>
        }
      >
        <HeroNumber>{rupiah(kpi.total_revenue_idr)}</HeroNumber>
        <div className="mt-2.5">
          <DeltaChip
            value={revDelta}
            label={
              prev
                ? `vs ${tgl(prev.start_date, false)} – ${tgl(prev.end_date, false)}`
                : ""
            }
          />
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <GlassStat
            icon="coffee"
            label="Cup terjual"
            value={`${num(kpi.total_cups_sold)} cup`}
            sub={`± ${num(Math.round(kpi.total_cups_sold / days))} cup per hari`}
          />
          <GlassStat
            icon="receipt"
            label="Transaksi"
            value={num(kpi.total_transactions)}
            sub={`${rupiah(kpi.avg_order_value_idr)} per transaksi`}
          />
          <GlassStat
            className="col-span-2 sm:col-span-1"
            icon="qr"
            label="Dibayar lewat QRIS"
            value={`${persen(kpi.qris_share_pct)}%`}
            sub={
              <>
                <StackBar
                  track="bg-white/15"
                  className="mb-1.5 mt-0.5 h-1.5"
                  segments={[[kpi.qris_share_pct, "bg-amber", "QRIS"]]}
                />
                Tunai {persen(kpi.cash_share_pct)}%
                {kpi.unknown_payment_transactions > 0 &&
                  ` • ${num(kpi.unknown_payment_transactions)} tanpa metode`}
              </>
            }
          />
        </dl>
      </ReportHero>

      <Insights
        items={[
          top5[0] && [
            "coffee",
            "Menu terlaris",
            top5[0].menu_name,
            `${num(top5[0].qty_sold)} ${top5[0].unit_type} terjual`,
          ],
          bestCart && [
            "truck",
            "Gerobak teratas",
            cartLabel(bestCart.cart_id),
            rupiah(bestCart.total_revenue_idr),
          ],
          bestDay && [
            "calendar",
            "Hari terbaik",
            tgl(bestDay.date, false),
            rupiah(bestDay.revenue_idr),
          ],
        ]}
      />

      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card
          icon="trendingUp"
          title="Pendapatan per bulan"
          subtitle={`${bulan(monthly[0].month)} – ${bulan(lastMonth.month)} ${lastMonth.month.slice(0, 4)}`}
          action={
            mom != null ? (
              <Pill tone={mom >= 0 ? "ok" : "bad"}>
                {mom >= 0 ? "+" : ""}
                {persen(mom.toFixed(1))}% dari bulan lalu
              </Pill>
            ) : partial && monthly.length > 1 ? (
              <Pill tone="muted">Bulan terakhir belum penuh</Pill>
            ) : null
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
                <Bar dataKey="v" radius={[8, 8, 0, 0]} maxBarSize={56}>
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
          {partial && (
            <p className="mt-1 text-[11px] text-muted">
              Data {bulan(lastMonth.month)} baru sampai {tgl(end)}, jadi belum
              sebanding dengan bulan penuh.
            </p>
          )}
        </Card>

        <Card
          icon="coffee"
          title="5 menu terlaris"
          subtitle="Urut jumlah terjual, persen = sumbangan omzet"
        >
          <ol className="space-y-3.5">
            {top5.map((m, i) => (
              <li key={m.menu_id} className="flex items-start gap-3">
                <RankBadge n={i + 1} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate font-semibold text-espresso">
                      {m.menu_name}
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      {num(m.qty_sold)} {m.unit_type} ·{" "}
                      <b className="text-espresso">
                        {persen(m.revenue_share_pct)}%
                      </b>
                    </span>
                  </div>
                  <MiniBar
                    className="mt-1.5"
                    pct={(m.qty_sold / (top5[0].qty_sold || 1)) * 100}
                  />
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card
        icon="grid"
        title="Kategori mana yang paling menghasilkan?"
        subtitle="Porsi omzet tiap kategori, beserta laba kotor perkiraan"
        className="mt-4"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {cats.map((c) => (
            <div key={c.category} className="rounded-2xl bg-cream p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted">{c.category}</p>
                <span className="text-xs font-bold tabular-nums text-amber-deep">
                  {persen(c.revenue_share_pct)}%
                </span>
              </div>
              <p className="mt-1 font-display text-xl text-espresso">
                {rupiah(c.total_revenue_idr)}
              </p>
              <MiniBar className="mt-2 bg-white" pct={c.revenue_share_pct} />
              <p className="mt-2 text-[11px] text-muted">
                {num(c.qty_sold)} terjual • laba{" "}
                {ringkas(c.estimated_profit_idr)}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card
        icon="list"
        title="Rekap penjualan"
        subtitle={
          tab === "gerobak"
            ? "Per unit gerobak pada periode terpilih"
            : "Per hari, 14 hari terakhir pada periode"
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
        {tab === "gerobak" ? (
          <>
            <ul className="space-y-2.5">
              {carts.map((c) => (
                <ListCard key={c.cart_id}>
                  <div className="flex items-start gap-3">
                    <CartBadge id={c.cart_id} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-display text-[1.05rem] leading-tight text-espresso">
                            {c.cart_name}
                          </p>
                          {c.staff_alias && (
                            <p className="mt-0.5 truncate text-xs text-muted">
                              {c.staff_alias}
                            </p>
                          )}
                        </div>
                        <p className="shrink-0 text-right font-display text-lg leading-tight tabular-nums text-espresso">
                          {rupiah(c.total_revenue_idr)}
                        </p>
                      </div>
                      <MiniBar
                        className="mt-2"
                        pct={(c.total_revenue_idr / maxCart) * 100}
                      />
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <Chip icon="coffee">{num(c.total_cups_sold)} cup</Chip>
                        <Chip icon="clock">
                          {rupiah(c.avg_revenue_per_hour_idr)} / jam
                        </Chip>
                        <Chip icon="calendar">{num(c.total_shifts)} shift</Chip>
                        <Chip
                          icon="checkCircle"
                          tone={accTone(c.reconciliation_accuracy_pct)}
                        >
                          {persen(c.reconciliation_accuracy_pct)}% cocok
                        </Chip>
                      </div>
                    </div>
                  </div>
                </ListCard>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-cream px-4 py-3 text-sm">
              <b className="text-espresso">Total semua gerobak</b>
              <span className="tabular-nums text-muted">
                {num(tot.shifts)} shift • {num(tot.cups)} cup •{" "}
                <b className="text-espresso">{rupiah(tot.rev)}</b>
              </span>
            </div>
          </>
        ) : (
          <>
            <ul className="space-y-2">
              {shownDays.map((d) => (
                <li
                  key={d.date}
                  className="rounded-2xl border border-line bg-white px-3.5 py-3"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-semibold text-espresso">
                      {tgl(d.date)}
                      {d.weather && (
                        <span className="ml-1.5 text-xs font-normal text-muted">
                          {d.weather}
                        </span>
                      )}
                    </p>
                    <p className="font-bold tabular-nums text-espresso">
                      {rupiah(d.revenue_idr)}
                    </p>
                  </div>
                  <MiniBar
                    className="mt-1.5"
                    pct={(d.revenue_idr / maxDay) * 100}
                  />
                  <p className="mt-1.5 text-[11.5px] text-muted">
                    {num(d.transactions)} transaksi • {num(d.cups_sold)} cup
                    {d.bottles_sold > 0 && ` • ${num(d.bottles_sold)} botol`}
                  </p>
                </li>
              ))}
            </ul>
            {dailyRows.length > 7 && (
              <button
                type="button"
                onClick={() => setAllDays((v) => !v)}
                className={`${btnGhost} mt-3 w-full justify-center`}
              >
                {allDays
                  ? "Tampilkan 7 hari saja"
                  : `Lihat ${dailyRows.length} hari`}
                <Icon
                  name="chevronDown"
                  size={14}
                  className={allDays ? "rotate-180" : ""}
                />
              </button>
            )}
          </>
        )}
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
function Lokasi({ q, start, end }) {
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
  const best = L[0];
  const maxRev = Math.max(1, ...L.map((l) => l.total_revenue_idr));
  return (
    <>
      <ReportHero
        className="mt-4"
        icon="pin"
        label="Lokasi dengan omzet tertinggi"
        action={
          <HeroChip>
            {tgl(start, false)} – {tgl(end)}
          </HeroChip>
        }
      >
        <p className="mt-3 break-words font-display text-[clamp(1.5rem,6vw,2.1rem)] leading-tight text-cream">
          {shortLoc(best.location_name)}
        </p>
        <p className="mt-1 text-[13px] text-espresso-muted">{best.area}</p>
        <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <GlassStat
            className="col-span-2 sm:col-span-1"
            icon="wallet"
            label="Omzet"
            value={rupiah(best.total_revenue_idr)}
            sub={`${persen(best.rev_share_pct)}% dari seluruh omzet`}
          />
          <GlassStat
            icon="clock"
            label={
              <Term hint="Omzet dibagi jumlah jam gerobak benar-benar berjualan di lokasi ini. Cara adil membandingkan lokasi yang jam bukanya berbeda.">
                Omzet per jam
              </Term>
            }
            value={rupiah(best.revenue_per_hour_idr)}
            sub={`${num(Math.round(best.total_active_hours))} jam berjualan`}
          />
          <GlassStat
            icon="calendar"
            label="Jumlah shift"
            value={num(best.total_shifts)}
            sub={`${L.length} lokasi dibandingkan`}
          />
        </dl>
      </ReportHero>

      <Card
        className="mt-4"
        icon="trendingUp"
        title="Peringkat lokasi"
        subtitle="Diurutkan dari omzet terbesar"
      >
        <ul className="space-y-2.5">
          {L.map((l, i) => (
            <ListCard key={l.location_id}>
              <div className="flex items-start gap-3">
                <RankBadge n={i + 1} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-display text-[1.05rem] leading-tight text-espresso">
                        {shortLoc(l.location_name)}
                      </p>
                      <p className="truncate text-xs text-muted">{l.area}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-display text-lg leading-tight tabular-nums text-espresso">
                        {rupiah(l.total_revenue_idr)}
                      </p>
                      <p className="text-[11px] font-semibold text-amber-deep">
                        {persen(l.rev_share_pct)}% omzet
                      </p>
                    </div>
                  </div>
                  <MiniBar
                    className="mt-2"
                    pct={(l.total_revenue_idr / maxRev) * 100}
                  />
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Chip icon="clock" tone="amber">
                      {rupiah(l.revenue_per_hour_idr)} / jam
                    </Chip>
                    <Chip>Hari kerja {rupiah(l.weekday_rev_per_hour_idr)}</Chip>
                    <Chip>
                      Akhir pekan {rupiah(l.weekend_rev_per_hour_idr)}
                    </Chip>
                    <Chip icon="calendar">{num(l.total_shifts)} shift</Chip>
                  </div>
                </div>
              </div>
            </ListCard>
          ))}
        </ul>
      </Card>

      <Card
        className="mt-4"
        icon="clock"
        title="Jam paling ramai"
        subtitle="Rata-rata cup terjual per jam berjualan. Makin pekat, makin ramai."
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
        {top.length > 0 && (
          <ul className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {top.map((t) => (
              <li
                key={t.location_id}
                className="rounded-2xl bg-cream px-3.5 py-2.5"
              >
                <p className="truncate text-xs font-semibold text-muted">
                  {shortLoc(t.location_name)}
                </p>
                <p className="mt-1 flex flex-wrap gap-1.5">
                  {t.peak_hours.map((p) => (
                    <Chip key={p.hour} tone="amber">
                      {p.label} · {p.avg_cups_per_hour} cup
                    </Chip>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="mb-2 text-[11.5px] text-muted sm:hidden">
          Geser tabel ke samping untuk melihat semua jam.
        </p>
        <div className="no-scrollbar -mx-1 overflow-x-auto overscroll-x-contain px-1 pb-1">
          <table className="w-full min-w-[560px] border-separate border-spacing-0.5 text-[11px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-28 bg-white text-left font-semibold text-muted sm:w-40">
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
                  <td className="sticky left-0 z-10 max-w-28 truncate bg-white pr-2 text-xs font-semibold text-espresso sm:max-w-40">
                    {shortLoc(name)}
                  </td>
                  {grid2.hours.map((h) => {
                    const v = grid2.map[`${id}|${h}`];
                    return (
                      <td
                        key={h}
                        title={`${name} · ${String(h).padStart(2, "0")}:00 · ${v ?? "–"} cup/jam`}
                        className="h-8 rounded-md text-center font-semibold tabular-nums"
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
        <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-muted">
          Sepi
          <span
            aria-hidden="true"
            className="h-2 w-28 rounded-full"
            style={{
              background:
                "linear-gradient(90deg, rgba(230,126,34,.15), rgba(230,126,34,1))",
            }}
          />
          Ramai
        </div>
      </Card>
    </>
  );
}

/* ───── Rekonsiliasi ───── */
const STATUS_BAR = {
  cocok: "bg-emerald",
  perlu_cek: "bg-amber",
  selisih_tinggi: "bg-red",
  data_tidak_lengkap: "bg-muted/50",
  berjalan: "bg-espresso",
};
const STATUS_STRIPE = {
  cocok: "bg-emerald",
  perlu_cek: "bg-amber",
  selisih_tinggi: "bg-red",
  data_tidak_lengkap: "bg-muted/40",
  berjalan: "bg-espresso",
};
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
  if (!s.total_shifts)
    return (
      <div className="mt-4">
        <EmptyState />
      </div>
    );
  const pick = (k) => {
    setStatus(status === k ? "" : k);
    setPage(1);
  };
  const exportAll = async () => {
    setBusyExport(true);
    try {
      const { api } = await import("../../lib/api.js");
      // Ambil semua halaman (maks. 200 baris per permintaan), bukan hanya 200 baris pertama.
      const rows = [];
      let p = 1;
      let pages = 1;
      do {
        const part = await api(
          `${EP.reconciliation}?${f.qs({ status, sort, page: p, limit: 200 })}`,
        );
        rows.push(...part.shift_details);
        pages = part.pagination.pages;
        p += 1;
      } while (p <= pages && p <= 50);
      downloadCsv("rekonsiliasi-shift.csv", SHIFT_COLS, rows);
    } finally {
      setBusyExport(false);
    }
  };
  const closed = s.total_shifts - s.running_shifts;
  const rate = closed ? (s.matched_shifts / closed) * 100 : null;
  const attn = s.perlu_cek_shifts + s.high_discrepancy_shifts;
  const share = (v) => (closed ? (v / closed) * 100 : 0);
  const cards = [
    ["cocok", s.matched_shifts],
    ["perlu_cek", s.perlu_cek_shifts],
    ["selisih_tinggi", s.high_discrepancy_shifts],
    ["data_tidak_lengkap", s.incomplete_shifts],
  ];
  const adopt = d.payment_adoption_by_location;
  return (
    <>
      <ReportHero
        className="mt-4"
        icon="checkCircle"
        label={
          <Term hint="Shift adalah satu sesi jualan sebuah gerobak dalam sehari. Rekonsiliasi membandingkan jumlah cup dan uang setoran staf dengan catatan penjualan di sistem.">
            Kecocokan catatan shift
          </Term>
        }
        action={<HeroChip>{num(s.total_shifts)} shift</HeroChip>}
      >
        <HeroNumber>
          {rate == null ? "—" : `${persen(rate.toFixed(0))}%`}
        </HeroNumber>
        <p className="mt-2 text-[13px] text-espresso-muted">
          {rate == null
            ? "Belum ada shift yang selesai pada periode ini."
            : attn > 0
              ? `${num(attn)} shift perlu dicek, sisanya sudah cocok.`
              : "Semua shift yang selesai sudah cocok."}
        </p>
        <StackBar
          className="mt-3"
          track="bg-white/15"
          segments={cards.map(([k, v]) => [
            share(v),
            STATUS_BAR[k],
            `${STATUS[k][0]}: ${v}`,
          ])}
        />
        <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <GlassStat
            icon="coffee"
            label="Selisih cup"
            value={`${num(s.total_cup_diff)} cup`}
            sub={`${num(s.shifts_with_cup_diff)} shift berselisih`}
          />
          <GlassStat
            icon="banknote"
            label="Selisih uang tunai"
            value={rupiah(s.total_abs_cash_diff_idr)}
            sub={`Bersih ${signedRupiah(s.net_cash_diff_idr, rupiah)}`}
          />
          <GlassStat
            className="col-span-2 sm:col-span-1"
            icon="alert"
            label="Data belum lengkap"
            value={`${num(s.incomplete_shifts)} shift`}
            sub={
              s.running_shifts > 0
                ? `${num(s.running_shifts)} shift masih berjalan`
                : "Stok akhir belum terisi"
            }
          />
        </dl>
      </ReportHero>

      <Card
        className="mt-4"
        icon="list"
        title="Pilih status untuk memfilter"
        subtitle="Ketuk kartu untuk menampilkan shift berstatus itu saja"
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map(([k, v]) => (
            <button
              key={k}
              type="button"
              onClick={() => pick(k)}
              aria-pressed={status === k}
              className={`rounded-2xl p-3.5 text-left transition focus-visible:outline-2 focus-visible:outline-amber ${status === k ? "bg-amber-soft ring-2 ring-amber" : "bg-cream hover:shadow-card"}`}
            >
              <StatusPill s={k} />
              <p className="mt-3 font-display text-2xl text-espresso">
                {num(v)}
              </p>
              <p className="text-xs text-muted">
                shift
                {closed ? ` · ${persen(share(v).toFixed(0))}%` : ""}
              </p>
            </button>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card
          icon="truck"
          title="Status per gerobak"
          subtitle="Hijau cocok, kuning perlu cek, merah selisih tinggi"
        >
          <ul className="space-y-2.5">
            {d.by_cart.map((c) => (
              <ListCard key={c.cart_id}>
                <div className="flex items-center gap-3">
                  <CartBadge id={c.cart_id} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-semibold text-espresso">
                        {c.cart_name}
                      </p>
                      <p className="shrink-0 text-xs tabular-nums text-muted">
                        {num(c.cocok)} dari {num(c.total_shifts)} cocok
                      </p>
                    </div>
                    <StackBar
                      className="mt-2"
                      segments={[
                        [
                          c.total_shifts ? (c.cocok / c.total_shifts) * 100 : 0,
                          "bg-emerald",
                          `Cocok: ${c.cocok}`,
                        ],
                        [
                          c.total_shifts
                            ? (c.perlu_cek / c.total_shifts) * 100
                            : 0,
                          "bg-amber",
                          `Perlu cek: ${c.perlu_cek}`,
                        ],
                        [
                          c.total_shifts
                            ? (c.selisih_tinggi / c.total_shifts) * 100
                            : 0,
                          "bg-red",
                          `Selisih tinggi: ${c.selisih_tinggi}`,
                        ],
                        [
                          c.total_shifts
                            ? (c.data_tidak_lengkap / c.total_shifts) * 100
                            : 0,
                          "bg-muted/50",
                          `Data tidak lengkap: ${c.data_tidak_lengkap}`,
                        ],
                      ]}
                    />
                    {(c.selisih_tinggi > 0 || c.total_cup_diff > 0) && (
                      <p className="mt-1.5 text-[11.5px] text-muted">
                        {c.selisih_tinggi > 0 && (
                          <b className="text-red">
                            {c.selisih_tinggi} selisih tinggi
                          </b>
                        )}
                        {c.selisih_tinggi > 0 && c.total_cup_diff > 0 && " • "}
                        {c.total_cup_diff > 0 &&
                          `${num(c.total_cup_diff)} cup selisih`}
                      </p>
                    )}
                  </div>
                </div>
              </ListCard>
            ))}
          </ul>
        </Card>

        <Card
          icon="qr"
          title="Pembayaran QRIS per lokasi"
          subtitle="Porsi transaksi QRIS dibanding tunai"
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
            <ul className="space-y-3">
              {adopt.map((a) => (
                <li key={a.location_id}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-espresso">
                      {shortLoc(a.location_name)}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">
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
        icon="receipt"
        title="Daftar shift"
        subtitle={`${num(d.pagination.total)} shift${status ? ` berstatus ${STATUS[status][0].toLowerCase()}` : ""}`}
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
              <button className={btnGhost} onClick={() => pick(status)}>
                Hapus filter
              </button>
            )}
            <button
              className={btnGhost}
              onClick={exportAll}
              disabled={busyExport || !d.pagination.total}
            >
              <Icon name="download" size={14} />{" "}
              {busyExport ? "Menyiapkan…" : "Ekspor CSV"}
            </button>
          </div>
        }
      >
        {!d.shift_details.length ? (
          <SoftEmpty icon="checkCircle" title="Tidak ada shift di sini">
            Coba ganti status atau periode.
          </SoftEmpty>
        ) : (
          <ul
            className={`space-y-2.5 transition-opacity ${res.loading ? "opacity-60" : ""}`}
          >
            {d.shift_details.map((r) => {
              const noDeposit =
                r.setoran_tunai_fisik == null &&
                r.reconciliation_status !== "berjalan";
              const cashBad =
                r.selisih_tunai_idr != null &&
                Math.abs(r.selisih_tunai_idr) > 5000;
              const cupBad = r.cup_sisa != null && r.selisih_cup !== 0;
              return (
                <ListCard
                  key={r.shift_id}
                  className="relative overflow-hidden pl-5 sm:pl-6"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-0 w-1.5 ${STATUS_STRIPE[r.reconciliation_status] ?? "bg-muted/40"}`}
                  />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-espresso">
                        {tgl(r.shift_date)}
                        <span className="ml-1.5 text-xs font-normal text-muted">
                          {r.start_hm}–{r.end_hm ?? "…"}
                          {r.weather && ` · ${r.weather}`}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        <b className="text-espresso">{cartLabel(r.cart_id)}</b>{" "}
                        · {r.location_name}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {noDeposit && (
                        <Pill tone="warn">Setoran belum diisi</Pill>
                      )}
                      <StatusPill s={r.reconciliation_status} />
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Metric
                      label="Cup di sistem"
                      value={num(r.cup_tercatat_sistem)}
                    />
                    <Metric
                      label="Selisih cup"
                      value={
                        r.cup_sisa == null
                          ? "—"
                          : `${r.selisih_cup > 0 ? "+" : ""}${r.selisih_cup}`
                      }
                      tone={cupBad ? "text-red" : "text-muted"}
                    />
                    <Metric
                      label="Setoran tunai"
                      value={
                        r.setoran_tunai_fisik == null
                          ? "—"
                          : rupiah(r.setoran_tunai_fisik)
                      }
                    />
                    <Metric
                      label="Selisih tunai"
                      value={signedRupiah(r.selisih_tunai_idr, rupiah)}
                      tone={cashBad ? "text-red" : "text-muted"}
                    />
                  </div>
                </ListCard>
              );
            })}
          </ul>
        )}
        <Pager p={d.pagination} onPage={setPage} />
        {s.total_unknown_payment_idr > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-soft px-3.5 py-2.5 text-xs text-espresso">
            <Icon
              name="info"
              size={15}
              className="mt-px shrink-0 text-amber-deep"
            />
            <span>
              Transaksi tanpa metode bayar senilai{" "}
              <b>{rupiah(s.total_unknown_payment_idr)}</b> ikut membuat selisih
              kas terlihat lebih besar dari yang sebenarnya.
            </span>
          </p>
        )}
        <p className="mt-3 text-[11.5px] text-muted">
          Sisa cup dihitung otomatis dari transaksi. Cek stok fisik saat gerobak
          kembali.
        </p>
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
  const byCart = [
    ...a
      .reduce((m, r) => {
        if (!m.has(r.cart_id))
          m.set(r.cart_id, { id: r.cart_id, name: r.cart_name, rows: {} });
        m.get(r.cart_id).rows[r.day_type] = r;
        return m;
      }, new Map())
      .values(),
  ];
  const DAY = [
    ["weekday", "Hari kerja"],
    ["weekend", "Akhir pekan"],
  ];
  return (
    <>
      <Card
        className="mt-4"
        icon="coffee"
        title="Berapa cup yang sebaiknya dibawa?"
        subtitle="Angka besar adalah saran stok per shift. Cukup untuk 9 dari 10 shift."
      >
        <ul className="grid gap-3 lg:grid-cols-2">
          {byCart.map((c) => (
            <ListCard key={c.id}>
              <div className="flex items-center gap-3">
                <CartBadge id={c.id} />
                <p className="min-w-0 truncate font-display text-[1.05rem] text-espresso">
                  {c.name}
                </p>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {DAY.map(([k, label]) => {
                  const r = c.rows[k];
                  if (!r)
                    return (
                      <div
                        key={k}
                        className="rounded-xl bg-cream p-3 text-xs text-muted"
                      >
                        <p className="font-semibold">{label}</p>
                        <p className="mt-1">Belum ada shift selesai.</p>
                      </div>
                    );
                  // Cup terpakai menurut stok fisik vs yang tercatat di transaksi: bila jauh beda,
                  // catatan penjualan shift ini tidak lengkap dan sarannya tidak bisa dipercaya.
                  const usedPhys = r.avg_dibawa - r.avg_sisa;
                  const doubtful =
                    Math.abs(usedPhys - r.avg_terjual) >
                    Math.max(5, usedPhys * 0.25);
                  const saveable = !doubtful && r.gap_vs_current > 5;
                  const short = !doubtful && r.gap_vs_current < -5;
                  return (
                    <div key={k} className="rounded-xl bg-cream p-3">
                      <p className="text-xs font-semibold text-muted">
                        {label}
                      </p>
                      <p className="mt-1 font-display text-2xl leading-none tabular-nums text-espresso">
                        {r.recommended_stock}
                        <span className="ml-1 text-sm font-semibold text-muted">
                          cup
                        </span>
                      </p>
                      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                        Biasa bawa {num(Math.round(r.avg_dibawa))}, terjual{" "}
                        {num(Math.round(r.avg_terjual))}
                        <br />
                        Sisa {persen(r.avg_waste_pct)}% • habis {r.shifts_habis}
                        × dari {num(r.shifts)} shift
                      </p>
                      <div className="mt-2">
                        <Pill
                          tone={
                            doubtful
                              ? "warn"
                              : saveable
                                ? "ok"
                                : short
                                  ? "bad"
                                  : "muted"
                          }
                        >
                          {doubtful
                            ? "Catatan penjualan tidak lengkap"
                            : saveable
                              ? `Bisa hemat ±${r.gap_vs_current} cup`
                              : short
                                ? `Kurang ±${-r.gap_vs_current} cup`
                                : "Stok sudah pas"}
                        </Pill>
                        {doubtful && (
                          <p className="mt-1.5 text-[11px] text-muted">
                            Stok fisik terpakai ±{num(Math.round(usedPhys))}{" "}
                            cup, tapi transaksi hanya mencatat{" "}
                            {num(Math.round(r.avg_terjual))}. Periksa data
                            transaksinya dulu.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </ListCard>
          ))}
        </ul>
        <p className="mt-3 text-[11.5px] text-muted">{res.data.method}</p>
      </Card>
    </>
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
        right={
          <div className="flex flex-wrap items-center gap-2">
            {f.range?.max && (
              <Pill tone="muted">Data terakhir: {tgl(f.range.max)}</Pill>
            )}
            <button
              type="button"
              onClick={f.refresh}
              disabled={f.refreshing}
              className={btnGhost}
            >
              <Icon
                name="refresh"
                size={14}
                className={f.refreshing ? "animate-spin" : ""}
              />
              {f.refreshing ? "Memuat…" : "Perbarui data"}
            </button>
          </div>
        }
      />
      <FilterBar />
      <div className="mt-4">
        <ReportTabs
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
          {tab === "penjualan" && (
            <Penjualan q={q} start={f.start} end={f.end} />
          )}
          {tab === "lokasi" && <Lokasi q={q} start={f.start} end={f.end} />}
          {tab === "rekonsiliasi" && <Rekonsiliasi f={f} />}
          {tab === "stok" && <Stok q={q} />}
        </>
      )}
    </div>
  );
}
