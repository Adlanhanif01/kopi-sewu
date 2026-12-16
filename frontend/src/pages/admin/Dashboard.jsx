import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Card from "../../components/Card.jsx";
import Icon from "../../components/Icon.jsx";
import FilterBar from "../../components/FilterBar.jsx";
import AdminMap from "../../components/admin/AdminMap.jsx";
import { HowToRead } from "../../components/admin/Hint.jsx";
import {
  AttentionStrip,
  Highlights,
  HeroSummary,
  SectionTitle,
} from "../../components/admin/SummaryBits.jsx";
import { badgeStyle } from "../../components/admin/avatars.js";
import CartAuthToggle from "../../components/admin/CartAuthToggle.jsx";
import {
  AMBER,
  AMBER_LIGHT,
  C_QRIS,
  C_RAIN,
  C_TUNAI,
  Delta,
  EmptyState,
  Legend,
  StatusPill,
  axis,
  grid,
} from "../../components/admin/bits.jsx";
import {
  ChartTip,
  LoadState,
  PageHeader,
  Pill,
  btnGhost,
} from "../../components/ui.jsx";
import { useApi, useAutoReload } from "../../lib/useApi.js";
import ShiftPanel from "../../components/admin/ShiftPanel.jsx";
import { useFilters } from "../../lib/filters.jsx";
import { EP } from "../../lib/endpoints.js";
import { downloadCsv } from "../../lib/csv.js";
import {
  cartLabel,
  delta,
  num,
  persen,
  ringkas,
  rupiah,
  tgl,
} from "../../lib/format.js";

const TX_COLUMNS = [
  { label: "Tanggal", value: (r) => r.date },
  { label: "Waktu", value: (r) => r.time },
  { label: "Gerobak", value: (r) => cartLabel(r.cart_id) },
  { label: "Staf", value: (r) => r.staff_alias },
  { label: "Menu", value: (r) => r.items },
  { label: "Bayar", value: (r) => r.payment_method },
  { label: "Total (Rp)", value: (r) => r.total_idr },
];

const ma7 = (rows) =>
  rows.map((d, i) => {
    const w = rows.slice(Math.max(0, i - 6), i + 1);
    return {
      ...d,
      ma7: Math.round(w.reduce((a, b) => a + b.revenue_idr, 0) / w.length),
    };
  });

function RainDot({ cx, cy, payload }) {
  if (payload?.weather !== "Hujan" || cx == null) return null;
  return (
    <circle cx={cx} cy={cy} r={6} fill={C_RAIN} stroke="#fff" strokeWidth={2} />
  );
}

function TrendTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg bg-espresso px-3 py-2 text-[11px] text-cream shadow-float">
      <p className="font-bold">
        {tgl(d.date)}
        {d.weather ? ` · ${d.weather}` : ""}
      </p>
      <p>Omzet {rupiah(d.revenue_idr)}</p>
      <p>Rata-rata 7 hari {rupiah(d.ma7)}</p>
      <p>
        {num(d.transactions)} transaksi · {num(d.cups_sold)} cup
      </p>
    </div>
  );
}

export default function Dashboard() {
  const f = useFilters();
  const q = f.ready ? f.qs() : null;
  const sum = useApi(q && `${EP.summary}?${q}`);
  const loc = useApi(q && `${EP.dashLocations}?${q}`);
  const peak = useApi(q && `${EP.peakHours}?${q}`);
  const menus = useApi(q && `${EP.topMenus}?${q}`);
  const rec = useApi(
    q && `${EP.reconciliation}?${f.qs({ status: "selisih_tinggi", limit: 5 })}`,
  );
  const fleet = useApi(EP.fleet);
  useAutoReload(fleet.reload, 20000); // posisi GPS staf berubah terus
  const tx = useApi(EP.recentTx(8));
  const spreadsheet = useApi(EP.spreadsheet);
  useAutoReload(spreadsheet.reload, 30000);

  const hourly = useMemo(() => {
    if (!peak.data) return [];
    const acc = {};
    for (const r of peak.data.heatmap)
      (acc[r.hour] ??= []).push(r.avg_cups_per_shift_hour);
    return Object.entries(acc)
      .map(([h, v]) => ({
        hour: String(h).padStart(2, "0"),
        cups: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2),
      }))
      .sort((a, b) => a.hour.localeCompare(b.hour));
  }, [peak.data]);
  const trend = useMemo(
    () => (sum.data ? ma7(sum.data.daily_trend) : []),
    [sum.data],
  );

  const error =
    f.error || sum.error || loc.error || peak.error || menus.error || rec.error;
  const loading =
    !f.ready ||
    !sum.data ||
    !loc.data ||
    !peak.data ||
    !menus.data ||
    !rec.data;
  const header = (
    <PageHeader
      eyebrow="OPERASIONAL / RINGKASAN"
      title="Pantau hari, racik strategi."
      subtitle={
        f.start
          ? `Periode ${tgl(f.start)} s.d. ${tgl(f.end)} • ${f.cart === "ALL" ? "Semua gerobak" : cartLabel(f.cart)}`
          : "Memuat…"
      }
    />
  );
  if (error)
    return (
      <div>
        {header}
        <LoadState error={error} />
      </div>
    );
  if (loading)
    return (
      <div>
        {header}
        <LoadState />
      </div>
    );

  const { kpi, kpi_prev: prev } = sum.data;
  const carts = loc.data.cart_comparison;
  const topHour = hourly.reduce(
    (a, b) => (b.cups > a.cups ? b : a),
    hourly[0] ?? { hour: "--", cups: 0 },
  );
  const bestCart = carts.reduce(
    (a, b) => (b.total_revenue_idr > a.total_revenue_idr ? b : a),
    carts[0],
  );
  const top5 = menus.data.menus.slice(0, 5);
  const fl = fleet.data;
  const txRows = tx.data?.rows ?? [];
  const noData = kpi.total_transactions === 0;
  const pay = [
    { name: "QRIS", pct: kpi.qris_share_pct, c: C_QRIS },
    { name: "Tunai", pct: kpi.cash_share_pct, c: C_TUNAI },
  ];
  const weekday = sum.data.weekday_profile;
  const bestDay = weekday.reduce(
    (a, b) => (b.avg_revenue_idr > a.avg_revenue_idr ? b : a),
    weekday[0],
  );

  return (
    <div className="min-w-0">
      <div className="min-w-0">
        {header}
        <HowToRead id="ringkasan">
          <p>
            Halaman ini merangkum penjualan <b>untuk periode yang dipilih</b> di
            bawah (misalnya 7 hari terakhir). Ganti periode untuk melihat
            rentang waktu lain.
          </p>
          <p>
            Kartu gelap di paling atas: <b>pemasukan</b> (uang masuk),{" "}
            <b>untung kotor</b> (pemasukan setelah dikurangi modal bahan),
            jumlah <b>transaksi</b>, dan <b>cup terjual</b>. Ketuk ikon (i)
            untuk arti tiap istilah.
          </p>
          <p>
            Kotak <b>Perlu perhatian</b> berwarna hijau bila semua aman, merah
            bila ada sesi jualan yang catatannya tidak cocok. Ketuk untuk
            melihat daftarnya, lalu tanyakan ke staf yang bertugas.
          </p>
        </HowToRead>
        <FilterBar />

        {/* ── Angka utama: satu kartu besar + peringatan + sorotan ── */}
        <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <HeroSummary
            revenue={rupiah(kpi.total_revenue_idr)}
            revenueDelta={delta(kpi.total_revenue_idr, prev?.total_revenue_idr)}
            marginPct={kpi.gross_margin_pct}
            profit={rupiah(kpi.estimated_gross_profit_idr)}
            profitDelta={delta(
              kpi.estimated_gross_profit_idr,
              prev?.estimated_gross_profit_idr,
            )}
            transactions={kpi.total_transactions}
            avgOrder={rupiah(kpi.avg_order_value_idr)}
            cups={kpi.total_cups_sold}
            bottles={kpi.total_bottles_sold}
            periodLabel={f.cart === "ALL" ? "Semua gerobak" : cartLabel(f.cart)}
          />
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-[auto_1fr]">
            <ShiftPanel>
              <AttentionStrip
                shifts={kpi.high_discrepancy_shifts}
                cups={kpi.total_unrecorded_cups}
              />
            </ShiftPanel>
            {!noData && (
              <Highlights
                items={[
                  [
                    "truck",
                    "Gerobak terlaris",
                    bestCart.cart_name,
                    rupiah(bestCart.total_revenue_idr),
                  ],
                  [
                    "clock",
                    "Jam paling ramai",
                    `Pukul ${topHour.hour}:00`,
                    `${topHour.cups} cup/jam`,
                  ],
                  [
                    "calendar",
                    "Hari tersibuk",
                    bestDay.day,
                    rupiah(bestDay.avg_revenue_idr),
                  ],
                ]}
              />
            )}
          </div>
        </div>

        {noData ? (
          <div className="mt-4">
            <EmptyState />
          </div>
        ) : (
          <>
            <div className="mt-8">
              <SectionTitle
                icon="trendingUp"
                title="Tren & pola penjualan"
                hint="Naik-turun pemasukan dan kapan pembeli datang"
              />
            </div>
            <Card
              reveal
              icon="trendingUp"
              title="Tren pemasukan harian"
              subtitle={`${num(trend.length)} hari • titik biru = hari hujan`}
              action={
                <Pill tone="muted">
                  Rata-rata{" "}
                  {rupiah(kpi.total_revenue_idr / Math.max(kpi.active_days, 1))}
                  /hari
                </Pill>
              }
            >
              {trend.length < 2 ? (
                <div className="rounded-2xl bg-cream px-4 py-8 text-center">
                  <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-amber-soft text-amber-deep">
                    <Icon name="calendar" size={20} />
                  </span>
                  <p className="mt-3 font-display text-lg text-espresso">
                    {trend[0]
                      ? `${tgl(trend[0].date)} · ${rupiah(trend[0].revenue_idr)}`
                      : "Belum ada data"}
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted">
                    Grafik tren butuh minimal 2 hari. Pilih periode{" "}
                    <b>7 hari</b> atau lebih di filter di atas untuk melihat
                    naik-turunnya pemasukan.
                  </p>
                </div>
              ) : (
                <>
                  <Legend
                    items={[
                      [AMBER, "Pemasukan harian"],
                      ["#3E2723", "Rata-rata 7 hari", "line"],
                      [C_RAIN, "Hari hujan"],
                    ]}
                  />
                  <div className="h-64">
                    <ResponsiveContainer>
                      <ComposedChart
                        data={trend}
                        margin={{ left: 0, right: 8, top: 6 }}
                      >
                        <defs>
                          <linearGradient
                            id="revFill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor={AMBER}
                              stopOpacity={0.3}
                            />
                            <stop
                              offset="100%"
                              stopColor={AMBER}
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...grid} />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(d) => tgl(d, false)}
                          fontSize={11}
                          minTickGap={32}
                          {...axis}
                        />
                        <YAxis
                          tickFormatter={ringkas}
                          fontSize={11}
                          width={52}
                          {...axis}
                        />
                        <Tooltip content={<TrendTip />} />
                        <Area
                          type="monotone"
                          dataKey="revenue_idr"
                          stroke={AMBER}
                          strokeWidth={2}
                          fill="url(#revFill)"
                          dot={<RainDot />}
                          activeDot={{ r: 4 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="ma7"
                          stroke="#3E2723"
                          strokeWidth={2}
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </Card>

            <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
              <Card
                reveal
                icon="truck"
                title="Pemasukan per gerobak"
                subtitle="Total pemasukan pada periode terpilih"
              >
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart
                      data={carts.map((c) => ({
                        name: cartLabel(c.cart_id),
                        v: c.total_revenue_idr,
                        id: c.cart_id,
                      }))}
                      margin={{ left: 0, right: 4, top: 6 }}
                    >
                      <CartesianGrid {...grid} />
                      <XAxis dataKey="name" fontSize={12} {...axis} />
                      <YAxis
                        tickFormatter={ringkas}
                        fontSize={11}
                        width={52}
                        {...axis}
                      />
                      <Tooltip
                        cursor={{ fill: "#fdebd7" }}
                        content={
                          <ChartTip format={(v, l) => `${l} · ${rupiah(v)}`} />
                        }
                      />
                      <Bar dataKey="v" radius={[6, 6, 0, 0]} maxBarSize={44}>
                        {carts.map((c) => (
                          <Cell
                            key={c.cart_id}
                            fill={
                              c.cart_id === bestCart.cart_id
                                ? AMBER
                                : AMBER_LIGHT
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-[11px] text-muted">
                  Tertinggi:{" "}
                  <b className="text-espresso">{bestCart.cart_name}</b>
                </p>
              </Card>

              <Card
                reveal
                revealDelay={60}
                icon="clock"
                title="Jam paling ramai"
                subtitle={`Puncak pukul ${topHour.hour}:00 (rata-rata ${topHour.cups} cup/jam)`}
              >
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart
                      data={hourly}
                      margin={{ left: 0, right: 4, top: 6 }}
                    >
                      <CartesianGrid {...grid} />
                      <XAxis dataKey="hour" fontSize={12} {...axis} />
                      <YAxis fontSize={11} width={32} {...axis} />
                      <Tooltip
                        cursor={{ fill: "#fdebd7" }}
                        content={
                          <ChartTip
                            format={(v, l) => `Pukul ${l}:00 · ${v} cup/jam`}
                          />
                        }
                      />
                      <Bar dataKey="cups" radius={[6, 6, 0, 0]} maxBarSize={28}>
                        {hourly.map((h) => (
                          <Cell
                            key={h.hour}
                            fill={h.hour === topHour.hour ? AMBER : AMBER_LIGHT}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-3">
              <Card
                reveal
                icon="qr"
                title="Metode pembayaran"
                subtitle="Dari transaksi yang tercatat metodenya"
              >
                <Legend
                  items={pay.map((p) => [p.c, `${p.name} ${persen(p.pct)}%`])}
                />
                <div
                  className="flex h-5 gap-0.5 overflow-hidden rounded-full"
                  role="img"
                  aria-label={`QRIS ${persen(kpi.qris_share_pct)} persen, tunai ${persen(kpi.cash_share_pct)} persen`}
                >
                  {pay.map((p) => (
                    <div
                      key={p.name}
                      style={{ width: `${p.pct}%`, background: p.c }}
                    />
                  ))}
                </div>
                {kpi.unknown_payment_transactions > 0 && (
                  <p className="mt-3 rounded-xl bg-amber-soft p-2.5 text-[11px] text-espresso">
                    <b>{num(kpi.unknown_payment_transactions)}</b> transaksi
                    tanpa metode bayar memicu selisih kas semu. Pastikan staf
                    selalu memilih Tunai/QRIS.
                  </p>
                )}
              </Card>
              <Card
                reveal
                revealDelay={60}
                icon="calendar"
                title="Hari tersibuk"
                subtitle={`Rata-rata pemasukan per hari • ${bestDay.day} tertinggi`}
              >
                <div className="h-40">
                  <ResponsiveContainer>
                    <BarChart
                      data={weekday}
                      margin={{ left: 0, right: 4, top: 6 }}
                    >
                      <CartesianGrid {...grid} />
                      <XAxis dataKey="day" fontSize={12} {...axis} />
                      <YAxis
                        tickFormatter={ringkas}
                        fontSize={11}
                        width={52}
                        {...axis}
                      />
                      <Tooltip
                        cursor={{ fill: "#fdebd7" }}
                        content={
                          <ChartTip format={(v, l) => `${l} · ${rupiah(v)}`} />
                        }
                      />
                      <Bar
                        dataKey="avg_revenue_idr"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={30}
                      >
                        {weekday.map((w) => (
                          <Cell
                            key={w.day}
                            fill={w.day === bestDay.day ? AMBER : AMBER_LIGHT}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card
                reveal
                revealDelay={120}
                icon="radio"
                title="Dampak cuaca"
                subtitle="Rata-rata pemasukan per hari"
              >
                <ul className="space-y-3">
                  {(() => {
                    const w = sum.data.weather_impact;
                    const mx = Math.max(1, ...w.map((x) => x.avg_revenue_idr));
                    return w.map((x) => (
                      <li key={x.weather}>
                        <div className="flex items-baseline justify-between text-sm">
                          <span className="font-semibold text-espresso">
                            {x.weather}{" "}
                            <span className="text-xs font-normal text-muted">
                              · {x.days} hari
                            </span>
                          </span>
                          <b className="tabular-nums text-espresso">
                            {rupiah(x.avg_revenue_idr)}
                          </b>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-amber-soft">
                          <div
                            className="h-full rounded-full bg-gradient-amber"
                            style={{
                              width: `${(x.avg_revenue_idr / mx) * 100}%`,
                            }}
                          />
                        </div>
                      </li>
                    ));
                  })()}
                </ul>
              </Card>
            </div>
          </>
        )}

        <div className="mt-8">
          <SectionTitle
            icon="pin"
            title="Lapangan hari ini"
            hint="Posisi gerobak dan izin tampilnya"
          />
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <Card
            reveal
            icon="pin"
            title="Peta lokasi jualan"
            subtitle="Di mana gerobak berjualan dan tempat mana yang paling laris"
            action={
              <Pill tone="ok">{loc.data.location_ranking.length} lokasi</Pill>
            }
          >
            <AdminMap locations={loc.data.location_ranking} carts={fl?.carts} />
          </Card>

          <Card
            reveal
            revealDelay={60}
            icon="truck"
            title="Armada & izin tampil"
            subtitle={
              fl
                ? `${fl.totals.active} aktif sekarang • izin menentukan gerobak boleh muncul di peta publik`
                : "Memuat…"
            }
            action={
              <Link to="/admin/gerobak" className={btnGhost}>
                Detail <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            {fleet.error && (
              <p
                role="alert"
                className="rounded-xl bg-red-soft p-3 text-xs text-red"
              >
                Gagal memuat armada: {fleet.error}
              </p>
            )}
            <ul className="space-y-2.5">
              {fl?.carts.map((c) => (
                <li
                  key={c.cart_id}
                  className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-3 transition-all duration-300 hover:border-amber/40 hover:shadow-card sm:min-h-[4.5rem] sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <span className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                    <span
                      aria-hidden="true"
                      style={badgeStyle(c.default_mode)}
                      className="grid size-11 shrink-0 place-items-center rounded-2xl text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)]"
                    >
                      {c.default_mode === "tetap" ? (
                        <Icon name="store" size={20} />
                      ) : (
                        <span className="font-display text-sm">
                          {cartLabel(c.cart_id)}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block break-words font-display text-sm leading-snug text-espresso sm:text-[0.95rem]">
                        {c.cart_name ?? cartLabel(c.cart_id)}
                      </b>
                      <span className="mt-0.5 flex min-w-0 items-center gap-2">
                        <span className="min-w-0 truncate text-xs text-muted">
                          {c.staff_alias || "Belum ada penjaga"}
                        </span>
                        <Pill
                          tone={
                            c.status === "aktif"
                              ? "ok"
                              : c.status === "diblokir"
                                ? "bad"
                                : "muted"
                          }
                          className="shrink-0 py-0.5! text-[11px]!"
                        >
                          {c.status === "aktif"
                            ? "Aktif"
                            : c.status === "diblokir"
                              ? "Diblokir"
                              : "Offline"}
                        </Pill>
                      </span>
                    </span>
                  </span>
                  <CartAuthToggle
                    cartId={c.cart_id}
                    name={c.cart_name}
                    initial={c.is_authorized}
                    onChanged={fleet.reload}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="mt-8">
          <SectionTitle
            icon="coffee"
            title="Menu & hal yang perlu dicek"
            hint="Apa yang laris dan sesi yang selisih"
          />
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <Card
            reveal
            icon="coffee"
            title="Top 5 menu terlaris"
            subtitle="Urut jumlah terjual • persen = sumbangan pemasukan"
            action={
              <Link to="/admin/menu" className={btnGhost}>
                Kelola menu
              </Link>
            }
          >
            {top5.every((m) => !m.qty_sold) ? (
              <EmptyState />
            ) : (
              <ol className="space-y-2.5">
                {top5.map((m, i) => (
                  <li
                    key={m.menu_id}
                    className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2.5"
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-xl font-display text-sm ${i === 0 ? "bg-gradient-amber text-espresso shadow-cta" : "bg-white text-muted ring-1 ring-line"}`}
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate font-semibold text-espresso">
                          {m.menu_name}
                        </span>
                        <span className="shrink-0 text-xs text-muted">
                          {num(m.qty_sold)} {m.unit_type}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-amber-soft">
                          <div
                            className="bg-gradient-amber h-full rounded-full"
                            style={{
                              width: `${(m.qty_sold / (top5[0].qty_sold || 1)) * 100}%`,
                            }}
                          />
                        </div>
                        <b className="w-10 shrink-0 text-right text-[11px] tabular-nums text-espresso">
                          {persen(m.revenue_share_pct)}%
                        </b>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card
            reveal
            revealDelay={60}
            icon="alert"
            title="Sesi jualan yang perlu dicek"
            subtitle="Selisih terbaru: stok cup beda ≥ 3 atau uang kas beda > Rp 30.000"
            action={
              <Link to="/admin/laporan?tab=rekonsiliasi" className={btnGhost}>
                Semua shift
              </Link>
            }
          >
            {rec.data.shift_details.length === 0 ? (
              <div className="rounded-2xl bg-emerald-soft px-4 py-8 text-center">
                <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-emerald text-white">
                  <Icon name="checkCircle" size={22} />
                </span>
                <p className="mt-2.5 text-sm font-semibold text-emerald">
                  Tidak ada shift dengan selisih tinggi
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {rec.data.shift_details.map((s) => (
                  <li
                    key={s.shift_id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-3 transition-all duration-300 hover:border-red/30 hover:shadow-card"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-soft text-red"
                      >
                        <Icon name="alert" size={17} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-espresso">
                          {cartLabel(s.cart_id)}{" "}
                          <span className="font-normal text-muted">
                            · {tgl(s.shift_date, false)}
                          </span>
                        </p>
                        <p className="truncate text-xs text-muted">
                          {s.location_name}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p className="rounded-full bg-red-soft px-2 py-0.5 font-bold tabular-nums text-red">
                        {s.selisih_cup > 0 ? "+" : ""}
                        {s.selisih_cup} cup
                      </p>
                      <p className="mt-1 tabular-nums text-muted">
                        {s.selisih_tunai_idr > 0 ? "+" : ""}
                        {rupiah(s.selisih_tunai_idr)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="mt-8">
          <SectionTitle
            icon="receipt"
            title="Transaksi"
            hint="Penjualan terakhir yang masuk"
          />
        </div>
        <Card
          reveal
          icon="receipt"
          title="Transaksi terbaru"
          subtitle={
            tx.data
              ? `${num(tx.data.total_today)} transaksi hari ini • ${num(tx.data.total_all)} total di database`
              : "Memuat…"
          }
          action={
            <Link to="/admin/transaksi" className={btnGhost}>
              Lihat semua <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {tx.error && (
            <p
              role="alert"
              className="rounded-xl bg-red-soft p-3 text-xs text-red"
            >
              Gagal memuat: {tx.error}
            </p>
          )}
          {!tx.loading && !tx.error && !txRows.length && (
            <EmptyState>Belum ada transaksi.</EmptyState>
          )}
          {txRows.length > 0 && (
            <>
              <ul className="space-y-2 md:hidden">
                {txRows.map((r) => (
                  <li
                    key={r.transaction_id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-cream px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`grid size-10 shrink-0 place-items-center rounded-xl ${r.payment_method === "QRIS" ? "bg-espresso text-cream" : r.payment_method === "Tunai" ? "bg-emerald-soft text-emerald" : "bg-amber-soft text-amber-deep"}`}
                      >
                        <Icon
                          name={r.payment_method === "QRIS" ? "qr" : "banknote"}
                          size={17}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-espresso">
                          {cartLabel(r.cart_id)}{" "}
                          <span className="font-medium text-muted">
                            · {r.staff_alias}
                          </span>
                        </p>
                        <p className="truncate text-xs text-muted">{r.items}</p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-muted">
                          {tgl(r.date, false)} {r.time} · {r.payment_method}
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 text-sm font-extrabold tabular-nums text-espresso">
                      {rupiah(r.total_idr)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[620px] text-sm">
                  <thead>
                    <tr className="bg-cream text-left text-[11px] tracking-wider text-muted [&>th:first-child]:rounded-l-xl [&>th:last-child]:rounded-r-xl">
                      {["WAKTU", "GEROBAK", "MENU / QTY", "BAYAR", "TOTAL"].map(
                        (h) => (
                          <th
                            key={h}
                            className={`px-3 py-2 font-semibold ${h === "TOTAL" ? "text-right" : ""}`}
                          >
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {txRows.map((r) => (
                      <tr
                        key={r.transaction_id}
                        className="border-t border-line hover:bg-cream"
                      >
                        <td className="px-3 py-3 tabular-nums text-muted">
                          {tgl(r.date, false)} {r.time}
                        </td>
                        <td className="px-3 py-3">
                          {cartLabel(r.cart_id)} · {r.staff_alias}
                        </td>
                        <td className="px-3 py-3">{r.items}</td>
                        <td className="px-3 py-3">
                          <Pill
                            tone={
                              r.payment_method === "QRIS"
                                ? "dark"
                                : r.payment_method === "Tunai"
                                  ? "ok"
                                  : "warn"
                            }
                          >
                            {r.payment_method}
                          </Pill>
                        </td>
                        <td className="px-3 py-3 text-right font-bold tabular-nums">
                          {rupiah(r.total_idr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-2xl bg-cream px-3.5 py-3">
            <span className="flex min-w-0 items-center gap-2 text-xs">
              <Icon name="refresh" size={14} className="shrink-0 text-muted" />
              <span
                role={
                  spreadsheet.error || spreadsheet.data?.last_error
                    ? "alert"
                    : "status"
                }
                aria-live="polite"
                title={
                  spreadsheet.data?.last_error || spreadsheet.error || undefined
                }
                className={`min-w-0 max-w-72 truncate text-xs ${
                  spreadsheet.error || spreadsheet.data?.last_error
                    ? "text-red"
                    : "text-muted"
                }`}
              >
                {spreadsheet.error
                  ? "Status spreadsheet tidak tersedia"
                  : spreadsheet.data?.last_error
                    ? `Sinkronisasi gagal: ${spreadsheet.data.last_error}`
                    : !spreadsheet.data?.sync_enabled
                      ? "Sinkronisasi belum dikonfigurasi"
                      : spreadsheet.data.pending_count > 0
                        ? `${num(spreadsheet.data.pending_count)} transaksi menunggu sinkronisasi`
                        : "Semua transaksi tersinkron"}
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadCsv("transaksi-terbaru.csv", TX_COLUMNS, txRows)
                }
                disabled={!txRows.length}
                className={btnGhost}
              >
                <Icon name="download" size={14} /> Unduh CSV
              </button>
              {spreadsheet.data?.url ? (
                <a
                  href={spreadsheet.data.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={btnGhost}
                >
                  <Icon name="external" size={14} /> Spreadsheet utama
                </a>
              ) : (
                <button type="button" disabled className={btnGhost}>
                  <Icon name="external" size={14} /> Spreadsheet belum disetel
                </button>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Asisten AI kini global: components/ai/AiChatWidget.jsx dipasang di layouts/AdminLayout.jsx. */}
    </div>
  );
}
