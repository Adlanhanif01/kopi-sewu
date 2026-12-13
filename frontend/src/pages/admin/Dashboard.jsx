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
import Kpi from "../../components/Kpi.jsx";
import Icon from "../../components/Icon.jsx";
import FilterBar from "../../components/FilterBar.jsx";
import AdminMap from "../../components/admin/AdminMap.jsx";
import { HowToRead, Term } from "../../components/admin/Hint.jsx";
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
      right={<Pill tone="warn">Data Simulasi Capstone (Agt–Okt 2026)</Pill>}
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
            Kotak di paling atas: <b>pemasukan</b> (uang masuk),{" "}
            <b>untung kotor</b> (pemasukan setelah dikurangi modal bahan),
            jumlah <b>transaksi</b>, dan <b>cup terjual</b>. Ketuk ikon (i)
            untuk arti tiap istilah.
          </p>
          <p>
            <b>Perlu perhatian</b> menandai sesi jualan yang catatannya tidak
            cocok. Sebaiknya ditanyakan ke staf yang bertugas.
          </p>
        </HowToRead>
        <FilterBar />

        <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-3 max-lg:[&>*:nth-child(1)]:col-span-2 max-lg:[&>*:nth-child(5)]:col-span-2 lg:[&>*:nth-child(5)]:col-span-2 2xl:grid-cols-5 2xl:[&>*:nth-child(5)]:col-span-1">
          <Kpi
            reveal
            accent
            icon="wallet"
            label={
              <Term hint="Total uang yang masuk dari penjualan, sebelum dikurangi modal bahan.">
                Pemasukan (omzet)
              </Term>
            }
            value={rupiah(kpi.total_revenue_idr)}
            hint={
              <Delta
                value={delta(kpi.total_revenue_idr, prev?.total_revenue_idr)}
              />
            }
            hintClass="text-muted"
          >
            <p className="mt-1 text-[11px] text-espresso-muted">
              Untung kotor {persen(kpi.gross_margin_pct)}% dari pemasukan
            </p>
          </Kpi>
          <Kpi
            reveal
            revealDelay={60}
            icon="trendingUp"
            label={
              <Term hint="Pemasukan dikurangi modal bahan (HPP). Belum termasuk sewa, gaji, dan biaya lain.">
                Untung kotor (perkiraan)
              </Term>
            }
            value={rupiah(kpi.estimated_gross_profit_idr)}
            hint={
              <Delta
                value={delta(
                  kpi.estimated_gross_profit_idr,
                  prev?.estimated_gross_profit_idr,
                )}
                label=""
              />
            }
            hintClass="text-muted"
          />
          <Kpi
            reveal
            revealDelay={120}
            icon="receipt"
            label={
              <Term hint="Berapa kali pelanggan membayar. Satu struk dihitung satu transaksi.">
                Transaksi
              </Term>
            }
            value={num(kpi.total_transactions)}
            hint={`Rata-rata ${rupiah(kpi.avg_order_value_idr)} / transaksi`}
            hintClass="text-muted"
          />
          <Kpi
            reveal
            revealDelay={180}
            icon="coffee"
            label="Cup terjual"
            value={`${num(kpi.total_cups_sold)} Cup`}
            hint={`+ ${num(kpi.total_bottles_sold)} botol`}
            hintClass="text-muted"
          />
          <ShiftPanel>
            <Kpi
              reveal
              revealDelay={240}
              icon="alert"
              label={
                <Term hint="Sesi jualan (shift) satu gerobak dalam sehari yang jumlah cup atau uang setorannya tidak cocok dengan catatan penjualan. Sebaiknya dicek ke staf.">
                  Perlu perhatian
                </Term>
              }
              value={`${num(kpi.high_discrepancy_shifts)} shift`}
              hint={`Selisih tinggi • ${num(kpi.total_unrecorded_cups)} cup selisih`}
              hintClass={
                kpi.high_discrepancy_shifts ? "text-red" : "text-emerald"
              }
            />
          </ShiftPanel>
        </div>

        {noData ? (
          <div className="mt-4">
            <EmptyState />
          </div>
        ) : (
          <>
            <Card
              reveal
              className="mt-4"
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
                    margin={{ left: -8, right: 8, top: 6 }}
                  >
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={AMBER} stopOpacity={0.3} />
                        <stop offset="100%" stopColor={AMBER} stopOpacity={0} />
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
                      width={44}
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
            </Card>

            <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
              <Card
                reveal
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
                title="Jam paling ramai"
                subtitle={`Puncak pukul ${topHour.hour}:00 (rata-rata ${topHour.cups} cup/jam)`}
              >
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart
                      data={hourly}
                      margin={{ left: -16, right: 4, top: 6 }}
                    >
                      <CartesianGrid {...grid} />
                      <XAxis dataKey="hour" fontSize={12} {...axis} />
                      <YAxis fontSize={11} width={36} {...axis} />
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
                title="Hari tersibuk"
                subtitle={`Rata-rata pemasukan per hari • ${bestDay.day} tertinggi`}
              >
                <div className="h-40">
                  <ResponsiveContainer>
                    <BarChart
                      data={weekday}
                      margin={{ left: -16, right: 4, top: 6 }}
                    >
                      <CartesianGrid {...grid} />
                      <XAxis dataKey="day" fontSize={12} {...axis} />
                      <YAxis
                        tickFormatter={ringkas}
                        fontSize={11}
                        width={40}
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

        <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
          <Card
            reveal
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
            <ul className="divide-y divide-line">
              {fl?.carts.map((c) => (
                <li
                  key={c.cart_id}
                  className="flex min-h-14 items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`size-2 shrink-0 rounded-full ${c.status === "aktif" ? "bg-emerald" : c.status === "diblokir" ? "bg-red" : "bg-black/25"}`}
                    />
                    <span className="min-w-0">
                      <b className="text-espresso">{cartLabel(c.cart_id)}</b>
                      <span className="block truncate text-xs text-muted">
                        {c.staff_alias} ·{" "}
                        {c.status === "aktif"
                          ? "aktif"
                          : c.status === "diblokir"
                            ? "diblokir"
                            : "offline"}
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

        <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
          <Card
            reveal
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
            )}
          </Card>

          <Card
            reveal
            revealDelay={60}
            title="Sesi jualan yang perlu dicek"
            subtitle="Selisih terbaru: stok cup beda ≥ 3 atau uang kas beda > Rp 30.000"
            action={
              <Link to="/admin/laporan?tab=rekonsiliasi" className={btnGhost}>
                Semua shift
              </Link>
            }
          >
            {rec.data.shift_details.length === 0 ? (
              <p className="rounded-2xl bg-emerald-soft py-8 text-center text-sm font-semibold text-emerald">
                Tidak ada shift dengan selisih tinggi 🎉
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {rec.data.shift_details.map((s) => (
                  <li
                    key={s.shift_id}
                    className="flex items-start justify-between gap-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-espresso">
                        {cartLabel(s.cart_id)}{" "}
                        <span className="font-normal text-muted">
                          · {tgl(s.shift_date, false)}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted">
                        {s.location_name}
                      </p>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p className="font-bold tabular-nums text-red">
                        {s.selisih_cup > 0 ? "+" : ""}
                        {s.selisih_cup} cup
                      </p>
                      <p className="tabular-nums text-muted">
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

        <Card
          reveal
          title="Transaksi terbaru"
          subtitle={
            tx.data
              ? `${num(tx.data.total_today)} transaksi hari ini • ${num(tx.data.total_all)} total di database`
              : "Memuat…"
          }
          className="mt-4"
          action={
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
                className={`max-w-56 truncate text-xs ${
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
              <Link to="/admin/transaksi" className={btnGhost}>
                Lihat semua
              </Link>
            </div>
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
              <ul className="divide-y divide-line md:hidden">
                {txRows.map((r) => (
                  <li
                    key={r.transaction_id}
                    className="flex items-start justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-espresso">
                        {cartLabel(r.cart_id)}{" "}
                        <span className="font-medium text-muted">
                          · {r.staff_alias}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted">{r.items}</p>
                      <p className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                        <span className="tabular-nums">
                          {tgl(r.date, false)} {r.time}
                        </span>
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
                      </p>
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
                    <tr className="bg-cream text-left text-[11px] tracking-wider text-muted">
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
        </Card>
      </div>

      {/* Asisten AI kini global: components/ai/AiChatWidget.jsx dipasang di layouts/AdminLayout.jsx. */}
    </div>
  );
}
