import { query } from "../db/pool.js";
import { RECON_CTE } from "../lib/recon.js";
import { TX_WHERE, SHIFT_WHERE, params, addDays } from "../lib/filters.js";

const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const pct = (a, b) => (b ? r1((a / b) * 100) : 0);
const n = (v) => Number(v ?? 0);

export const DATA_LABEL = "DATA SINTETIS (SIMULASI CAPSTONE)";
const meta = (f, extra = {}) => ({
  start_date: f.start,
  end_date: f.end,
  cart_id: f.cart,
  data_range: f.range,
  has_data: f.hasData,
  data_label: DATA_LABEL,
  generated_at: new Date().toISOString(),
  ...extra,
});

/* ───────────────────────────── RINGKASAN ───────────────────────────── */

async function kpiFor(start, end, cart) {
  const { rows } = await query(
    `SELECT COALESCE(SUM(t.total_price),0)::float8                                         AS revenue,
            COALESCE(SUM(t.total_price - t.hpp_asumsi_total),0)::float8                    AS profit,
            COUNT(*)::int                                                                  AS tx,
            COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='cup'),0)::int                   AS cups,
            COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='botol'),0)::int                 AS bottles,
            COUNT(*) FILTER (WHERE t.payment_method='QRIS')::int                           AS qris,
            COUNT(*) FILTER (WHERE t.payment_method='Tunai')::int                          AS tunai,
            COUNT(*) FILTER (WHERE t.payment_method='Tidak Diketahui')::int                AS unknown,
            COUNT(DISTINCT t.transaction_timestamp::date)::int                             AS active_days
       FROM transactions t WHERE ${TX_WHERE}`,
    [start, end, cart],
  );
  return rows[0];
}

export async function getSummary(f) {
  const [cur, daily, weather, monthly, wk, pay, rec] = await Promise.all([
    kpiFor(f.start, f.end, f.cart),
    query(
      `SELECT to_char(t.transaction_timestamp::date,'YYYY-MM-DD') AS date,
              SUM(t.total_price)::float8 AS revenue_idr,
              SUM(t.total_price - t.hpp_asumsi_total)::float8 AS estimated_profit_idr,
              COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='cup'),0)::int AS cups_sold,
              COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='botol'),0)::int AS bottles_sold,
              COUNT(*)::int AS transactions,
              (EXTRACT(isodow FROM t.transaction_timestamp) >= 6) AS is_weekend,
              (EXTRACT(day FROM t.transaction_timestamp) >= 25 OR EXTRACT(day FROM t.transaction_timestamp) <= 3) AS is_payday
         FROM transactions t WHERE ${TX_WHERE}
        GROUP BY 1, 7, 8 ORDER BY 1`,
      params(f),
    ),
    query(
      `SELECT to_char(s.shift_date,'YYYY-MM-DD') AS date, CASE WHEN bool_or(s.weather = 'Hujan') THEN 'Hujan' ELSE mode() WITHIN GROUP (ORDER BY s.weather) END AS weather
         FROM shifts s WHERE ${SHIFT_WHERE} AND s.weather IS NOT NULL GROUP BY 1`,
      params(f),
    ),
    query(
      `SELECT to_char(date_trunc('month', t.transaction_timestamp),'YYYY-MM') AS month,
              COUNT(DISTINCT t.transaction_timestamp::date)::int AS days,
              SUM(t.total_price)::float8 AS revenue_idr,
              SUM(t.total_price - t.hpp_asumsi_total)::float8 AS estimated_profit_idr,
              COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='cup'),0)::int AS cups_sold,
              COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='botol'),0)::int AS bottles_sold,
              COUNT(*)::int AS transactions
         FROM transactions t WHERE ${TX_WHERE} GROUP BY 1 ORDER BY 1`,
      params(f),
    ),
    query(
      `SELECT EXTRACT(isodow FROM d)::int AS isodow, ROUND(AVG(rev))::float8 AS avg_revenue_idr, COUNT(*)::int AS days
         FROM (SELECT t.transaction_timestamp::date AS d, SUM(t.total_price) AS rev
                 FROM transactions t WHERE ${TX_WHERE} GROUP BY 1) x
        GROUP BY 1 ORDER BY 1`,
      params(f),
    ),
    query(
      `SELECT t.payment_method AS method, COUNT(*)::int AS transactions, SUM(t.total_price)::float8 AS revenue_idr
         FROM transactions t WHERE ${TX_WHERE} GROUP BY 1 ORDER BY 3 DESC`,
      params(f),
    ),
    query(
      `WITH ${RECON_CTE}
       SELECT COUNT(*) FILTER (WHERE cup_sisa IS NOT NULL AND shift_status <> 'aktif' AND selisih_cup <> 0)::int AS shifts_with_cup_diff,
              COALESCE(SUM(ABS(selisih_cup)) FILTER (WHERE cup_sisa IS NOT NULL AND shift_status <> 'aktif'),0)::int AS total_unrecorded_cups,
              COUNT(*) FILTER (WHERE reconciliation_status = 'selisih_tinggi')::int AS high_shifts
         FROM recon`,
      params(f),
    ),
  ]);

  // Periode pembanding: rentang sama panjang tepat sebelum periode terpilih (hanya jika masih ada datanya).
  let prev = null;
  if (f.range.min && f.start > f.range.min) {
    const pEnd = addDays(f.start, -1);
    const pStart = addDays(f.start, -f.days);
    const p = await kpiFor(pStart, pEnd, f.cart);
    if (p.tx > 0)
      prev = {
        start_date: pStart,
        end_date: pEnd,
        total_revenue_idr: p.revenue,
        total_transactions: p.tx,
        total_cups_sold: p.cups,
        avg_order_value_idr: Math.round(p.revenue / p.tx),
        estimated_gross_profit_idr: p.profit,
      };
  }

  const known = cur.qris + cur.tunai;
  const wmap = Object.fromEntries(weather.rows.map((w) => [w.date, w.weather]));
  const dailyTrend = daily.rows.map((d) => ({
    ...d,
    weather: wmap[d.date] ?? null,
  }));

  const byWeather = {};
  for (const d of dailyTrend) {
    if (!d.weather) continue;
    (byWeather[d.weather] ??= []).push(d.revenue_idr);
  }
  const DOW = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  return {
    meta: meta(f),
    kpi: {
      total_revenue_idr: cur.revenue,
      estimated_gross_profit_idr: cur.profit,
      gross_margin_pct: cur.revenue ? r1((cur.profit / cur.revenue) * 100) : 0,
      total_transactions: cur.tx,
      total_cups_sold: cur.cups,
      total_bottles_sold: cur.bottles,
      avg_order_value_idr: cur.tx ? Math.round(cur.revenue / cur.tx) : 0,
      qris_share_pct: pct(cur.qris, known),
      cash_share_pct: pct(cur.tunai, known),
      unknown_payment_transactions: cur.unknown,
      active_days: cur.active_days,
      shifts_with_cup_discrepancy: rec.rows[0].shifts_with_cup_diff,
      total_unrecorded_cups: rec.rows[0].total_unrecorded_cups,
      high_discrepancy_shifts: rec.rows[0].high_shifts,
    },
    kpi_prev: prev,
    daily_trend: dailyTrend,
    monthly_trend: monthly.rows.map((m) => ({
      ...m,
      margin_pct: m.revenue_idr
        ? r2((m.estimated_profit_idr / m.revenue_idr) * 100)
        : 0,
      avg_daily_revenue_idr: m.days ? Math.round(m.revenue_idr / m.days) : 0,
    })),
    weekday_profile: wk.rows.map((w) => ({
      day: DOW[w.isodow - 1],
      isodow: w.isodow,
      avg_revenue_idr: w.avg_revenue_idr,
      days: w.days,
    })),
    weather_impact: Object.entries(byWeather).map(([w, v]) => ({
      weather: w,
      days: v.length,
      avg_revenue_idr: Math.round(v.reduce((a, b) => a + b, 0) / v.length),
    })),
    payment_mix: pay.rows,
  };
}

/* ───────────────────────── LOKASI & GEROBAK ───────────────────────── */

export async function getLocationsAndCarts(f) {
  const [loc, cart] = await Promise.all([
    query(
      `WITH sh AS (
         SELECT s.shift_id, s.location_id, s.cart_id, s.shift_date,
                COALESCE(EXTRACT(epoch FROM (s.end_time - s.start_time))/3600.0, 0) AS hrs,
                (EXTRACT(isodow FROM s.shift_date) >= 6) AS wkend
           FROM shifts s WHERE ${SHIFT_WHERE}
       ), tx AS (
         SELECT t.shift_id, SUM(t.total_price)::float8 AS rev,
                COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='cup'),0)::float8 AS cups
           FROM transactions t WHERE ${TX_WHERE} GROUP BY t.shift_id
       )
       SELECT l.location_id, l.location_name, l.area, l.zone_type, l.latitude::float8 AS latitude, l.longitude::float8 AS longitude,
              COUNT(sh.shift_id)::int AS total_shifts,
              ROUND(COALESCE(SUM(sh.hrs),0)::numeric,2)::float8 AS total_active_hours,
              COALESCE(SUM(tx.rev),0)::float8 AS total_revenue_idr,
              COALESCE(SUM(tx.cups),0)::float8 AS cups,
              COALESCE(SUM(tx.rev) FILTER (WHERE NOT sh.wkend),0)::float8 AS rev_wd, COALESCE(SUM(sh.hrs) FILTER (WHERE NOT sh.wkend),0)::float8 AS hrs_wd,
              COALESCE(SUM(tx.rev) FILTER (WHERE sh.wkend),0)::float8 AS rev_we,     COALESCE(SUM(sh.hrs) FILTER (WHERE sh.wkend),0)::float8 AS hrs_we
         FROM locations l
         LEFT JOIN sh ON sh.location_id = l.location_id
         LEFT JOIN tx ON tx.shift_id = sh.shift_id
        GROUP BY l.location_id ORDER BY total_revenue_idr DESC, l.location_id`,
      params(f),
    ),
    query(
      `WITH ${RECON_CTE},
       tx AS (SELECT t.shift_id, SUM(t.total_price)::float8 AS rev FROM transactions t WHERE ${TX_WHERE} GROUP BY t.shift_id),
       cs AS (
         SELECT r.cart_id, COUNT(*)::int AS total_shifts,
                COALESCE(SUM(EXTRACT(epoch FROM (s.end_time - s.start_time))/3600.0),0)::float8 AS hrs,
                COALESCE(SUM(tx.rev),0)::float8 AS rev,
                COALESCE(SUM(r.cup_tercatat_sistem),0)::int AS cups,
                COUNT(*) FILTER (WHERE r.reconciliation_status='cocok')::int AS cocok,
                COUNT(*) FILTER (WHERE r.reconciliation_status IN ('cocok','perlu_cek','selisih_tinggi','data_tidak_lengkap'))::int AS closed,
                COUNT(*) FILTER (WHERE r.reconciliation_status='data_tidak_lengkap')::int AS blind
           FROM recon r JOIN shifts s USING (shift_id) LEFT JOIN tx USING (shift_id) GROUP BY r.cart_id
       )
       SELECT c.cart_id, c.cart_name, c.unit_type, c.default_mode, c.staff_alias,
              COALESCE(cs.total_shifts,0) AS total_shifts, ROUND(COALESCE(cs.hrs,0)::numeric,2)::float8 AS total_active_hours,
              COALESCE(cs.rev,0) AS total_revenue_idr, COALESCE(cs.cups,0) AS total_cups_sold,
              COALESCE(cs.hrs,0) AS hrs, COALESCE(cs.cocok,0) AS cocok, COALESCE(cs.closed,0) AS closed, COALESCE(cs.blind,0) AS blind_spot_shifts
         FROM carts c LEFT JOIN cs ON cs.cart_id = c.cart_id
        WHERE ($3::text = 'ALL' OR c.cart_id = $3::text) ORDER BY c.cart_id`,
      params(f),
    ),
  ]);
  const totalRev = loc.rows.reduce((a, l) => a + l.total_revenue_idr, 0);
  return {
    meta: meta(f),
    location_ranking: loc.rows.map((l) => ({
      location_id: l.location_id,
      location_name: l.location_name,
      area: l.area,
      zone_type: l.zone_type,
      latitude: l.latitude,
      longitude: l.longitude,
      total_shifts: l.total_shifts,
      total_active_hours: l.total_active_hours,
      total_revenue_idr: l.total_revenue_idr,
      rev_share_pct: pct(l.total_revenue_idr, totalRev),
      revenue_per_hour_idr: l.total_active_hours
        ? Math.round(l.total_revenue_idr / l.total_active_hours)
        : 0,
      cups_per_hour: l.total_active_hours
        ? r2(l.cups / l.total_active_hours)
        : 0,
      weekday_rev_per_hour_idr: l.hrs_wd ? Math.round(l.rev_wd / l.hrs_wd) : 0,
      weekend_rev_per_hour_idr: l.hrs_we ? Math.round(l.rev_we / l.hrs_we) : 0,
    })),
    cart_comparison: cart.rows.map((c) => ({
      cart_id: c.cart_id,
      cart_name: c.cart_name,
      unit_type: c.unit_type,
      default_mode: c.default_mode,
      staff_alias: c.staff_alias,
      total_shifts: c.total_shifts,
      total_active_hours: c.total_active_hours,
      total_revenue_idr: c.total_revenue_idr,
      total_cups_sold: c.total_cups_sold,
      avg_revenue_per_hour_idr: c.hrs
        ? Math.round(c.total_revenue_idr / c.hrs)
        : 0,
      cups_per_hour: c.hrs ? r2(c.total_cups_sold / c.hrs) : 0,
      reconciliation_accuracy_pct: pct(c.cocok, c.closed),
      incomplete_shifts: c.blind_spot_shifts,
    })),
  };
}

/* ───────────────────────────── JAM RAMAI ───────────────────────────── */

export async function getPeakHours(f) {
  const { rows } = await query(
    `WITH cov AS (
       SELECT s.location_id,
              CASE WHEN EXTRACT(isodow FROM s.shift_date) >= 6 THEN 'weekend' ELSE 'weekday' END AS day_type,
              EXTRACT(hour FROM h)::int AS hour,
              SUM(EXTRACT(epoch FROM LEAST(s.end_time, h + interval '1 hour') - GREATEST(s.start_time, h)) / 3600.0) AS cov_hours
         FROM shifts s
        CROSS JOIN LATERAL generate_series(date_trunc('hour', s.start_time), s.end_time, interval '1 hour') h
        WHERE ${SHIFT_WHERE} AND s.end_time IS NOT NULL
          AND LEAST(s.end_time, h + interval '1 hour') > GREATEST(s.start_time, h)
        GROUP BY 1,2,3
     ), t AS (
       SELECT s.location_id,
              CASE WHEN EXTRACT(isodow FROM s.shift_date) >= 6 THEN 'weekend' ELSE 'weekday' END AS day_type,
              EXTRACT(hour FROM t.transaction_timestamp)::int AS hour,
              COUNT(*)::float8 AS tx,
              COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='cup'),0)::float8 AS cups
         FROM transactions t JOIN shifts s USING (shift_id)
        WHERE ${TX_WHERE} GROUP BY 1,2,3
     )
     SELECT l.location_id, l.location_name, l.zone_type, c.day_type, c.hour,
            ROUND(c.cov_hours::numeric,1)::float8 AS active_shift_hours,
            ROUND((COALESCE(t.tx,0)/c.cov_hours)::numeric,2)::float8 AS avg_transactions_per_shift_hour,
            ROUND((COALESCE(t.cups,0)/c.cov_hours)::numeric,2)::float8 AS avg_cups_per_shift_hour
       FROM cov c JOIN locations l USING (location_id)
       LEFT JOIN t USING (location_id, day_type, hour)
      WHERE c.cov_hours >= 1
      ORDER BY l.location_id, c.day_type, c.hour`,
    params(f),
  );
  const top = {};
  for (const r of rows) {
    const k = `${r.location_id}|${r.day_type}`;
    (top[k] ??= {
      location_id: r.location_id,
      location_name: r.location_name,
      day_type: r.day_type,
      rows: [],
    }).rows.push(r);
  }
  return {
    meta: meta(f),
    heatmap: rows,
    top_peak_hours_by_location: Object.values(top).map((g) => ({
      location_id: g.location_id,
      location_name: g.location_name,
      day_type: g.day_type,
      peak_hours: [...g.rows]
        .sort((a, b) => b.avg_cups_per_shift_hour - a.avg_cups_per_shift_hour)
        .slice(0, 3)
        .map((r) => ({
          hour: r.hour,
          label: `${String(r.hour).padStart(2, "0")}:00`,
          avg_cups_per_hour: r.avg_cups_per_shift_hour,
        })),
    })),
  };
}

/* ───────────────────────────── MENU ───────────────────────────── */

export async function getTopMenus(f, category = "ALL") {
  const [menus, cats, mix] = await Promise.all([
    query(
      `SELECT m.menu_id, m.menu_name, m.category, m.unit_type, m.price, m.hpp_asumsi, m.is_available,
              m.image_filename, m.image_gdrive_url,
              COALESCE(SUM(t.qty),0)::int AS qty_sold, COUNT(t.transaction_id)::int AS transactions,
              COALESCE(SUM(t.total_price),0)::float8 AS total_revenue_idr,
              COALESCE(SUM(t.total_price - t.hpp_asumsi_total),0)::float8 AS estimated_profit_idr
         FROM menu m
         LEFT JOIN transactions t ON t.menu_id = m.menu_id AND ${TX_WHERE}
        WHERE ($4::text = 'ALL' OR m.category = $4::text)
        GROUP BY m.menu_id ORDER BY qty_sold DESC, m.menu_id`,
      [...params(f), category],
    ),
    query(
      `SELECT t.category, SUM(t.qty)::int AS qty_sold, SUM(t.total_price)::float8 AS total_revenue_idr,
              SUM(t.total_price - t.hpp_asumsi_total)::float8 AS estimated_profit_idr
         FROM transactions t WHERE ${TX_WHERE} GROUP BY 1 ORDER BY 3 DESC`,
      params(f),
    ),
    query(
      `SELECT l.location_id, l.location_name,
              SUM(t.total_price) FILTER (WHERE t.category='Kopi')::float8 AS kopi,
              SUM(t.total_price) FILTER (WHERE t.category='Non Kopi')::float8 AS non_kopi,
              SUM(t.total_price) FILTER (WHERE t.category='Botolan')::float8 AS botolan,
              SUM(t.total_price)::float8 AS total
         FROM transactions t JOIN locations l USING (location_id) WHERE ${TX_WHERE}
        GROUP BY 1,2 ORDER BY 1`,
      params(f),
    ),
  ]);
  const totalRev = cats.rows.reduce((a, c) => a + c.total_revenue_idr, 0);
  return {
    meta: meta(f, { category }),
    category_summary: cats.rows.map((c) => ({
      ...c,
      revenue_share_pct: totalRev
        ? r2((c.total_revenue_idr / totalRev) * 100)
        : 0,
    })),
    menus: menus.rows.map((m) => ({
      ...m,
      profit_margin_pct: m.total_revenue_idr
        ? r1((m.estimated_profit_idr / m.total_revenue_idr) * 100)
        : r1(((m.price - m.hpp_asumsi) / m.price) * 100),
      revenue_share_pct: totalRev
        ? r2((m.total_revenue_idr / totalRev) * 100)
        : 0,
    })),
    category_mix_by_location: mix.rows.map((m) => ({
      location_id: m.location_id,
      location_name: m.location_name,
      kopi_pct: pct(n(m.kopi), m.total),
      non_kopi_pct: pct(n(m.non_kopi), m.total),
      botolan_pct: pct(n(m.botolan), m.total),
    })),
  };
}

/* ───────────────────────────── REKONSILIASI ───────────────────────────── */

export async function getReconciliation(
  f,
  { status, page = 1, limit = 25, sort = "date_desc" } = {},
) {
  const order =
    {
      date_desc: "shift_date DESC, shift_id DESC",
      date_asc: "shift_date ASC, shift_id ASC",
      cup_diff: "ABS(COALESCE(selisih_cup,0)) DESC, shift_date DESC",
      cash_diff: "ABS(selisih_tunai_idr) DESC, shift_date DESC",
    }[sort] ?? "shift_date DESC, shift_id DESC";

  const [sum, byCart, adoption, details] = await Promise.all([
    query(
      `WITH ${RECON_CTE}
       SELECT COUNT(*)::int AS total_shifts,
              COUNT(*) FILTER (WHERE reconciliation_status='cocok')::int AS matched_shifts,
              COUNT(*) FILTER (WHERE reconciliation_status='perlu_cek')::int AS perlu_cek_shifts,
              COUNT(*) FILTER (WHERE reconciliation_status='selisih_tinggi')::int AS high_discrepancy_shifts,
              COUNT(*) FILTER (WHERE reconciliation_status='data_tidak_lengkap')::int AS incomplete_shifts,
              COUNT(*) FILTER (WHERE reconciliation_status='berjalan')::int AS running_shifts,
              COUNT(*) FILTER (WHERE cup_sisa IS NOT NULL AND shift_status <> 'aktif' AND selisih_cup <> 0)::int AS shifts_with_cup_diff,
              COALESCE(SUM(ABS(selisih_cup)) FILTER (WHERE cup_sisa IS NOT NULL AND shift_status <> 'aktif'),0)::int AS total_cup_diff,
              COALESCE(SUM(ABS(selisih_tunai_idr)) FILTER (WHERE shift_status <> 'aktif'),0)::float8 AS total_abs_cash_diff_idr,
              COALESCE(SUM(selisih_tunai_idr) FILTER (WHERE shift_status <> 'aktif'),0)::float8 AS net_cash_diff_idr,
              COALESCE(SUM(nominal_metode_tidak_diketahui),0)::float8 AS total_unknown_payment_idr
         FROM recon`,
      params(f),
    ),
    query(
      `WITH ${RECON_CTE}
       SELECT c.cart_id, c.cart_name, COUNT(r.shift_id)::int AS total_shifts,
              COUNT(*) FILTER (WHERE r.reconciliation_status='cocok')::int AS cocok,
              COUNT(*) FILTER (WHERE r.reconciliation_status='perlu_cek')::int AS perlu_cek,
              COUNT(*) FILTER (WHERE r.reconciliation_status='selisih_tinggi')::int AS selisih_tinggi,
              COUNT(*) FILTER (WHERE r.reconciliation_status='data_tidak_lengkap')::int AS data_tidak_lengkap,
              COALESCE(SUM(ABS(r.selisih_cup)) FILTER (WHERE r.cup_sisa IS NOT NULL AND r.shift_status <> 'aktif'),0)::int AS total_cup_diff
         FROM carts c LEFT JOIN recon r ON r.cart_id = c.cart_id
        WHERE ($3::text = 'ALL' OR c.cart_id = $3::text) GROUP BY c.cart_id, c.cart_name ORDER BY c.cart_id`,
      params(f),
    ),
    query(
      `SELECT l.location_id, l.location_name,
              COUNT(*) FILTER (WHERE t.payment_method='QRIS')::int AS qris, COUNT(*) FILTER (WHERE t.payment_method='Tunai')::int AS tunai
         FROM transactions t JOIN locations l USING (location_id) WHERE ${TX_WHERE} GROUP BY 1,2`,
      params(f),
    ),
    query(
      `WITH ${RECON_CTE}
       SELECT *, COUNT(*) OVER()::int AS total_rows FROM recon
        WHERE ($4::text IS NULL OR reconciliation_status = $4::text)
        ORDER BY ${order} LIMIT $5 OFFSET $6`,
      [...params(f), status ?? null, limit, (page - 1) * limit],
    ),
  ]);
  const s = sum.rows[0];
  const total = details.rows[0]?.total_rows ?? 0;
  return {
    meta: meta(f),
    summary: {
      ...s,
      discrepancy_shifts: s.perlu_cek_shifts + s.high_discrepancy_shifts,
    },
    by_cart: byCart.rows,
    payment_adoption_by_location: adoption.rows
      .map((a) => ({
        location_id: a.location_id,
        location_name: a.location_name,
        qris_pct: pct(a.qris, a.qris + a.tunai),
        tunai_pct: pct(a.tunai, a.qris + a.tunai),
      }))
      .filter((a) => a.qris_pct + a.tunai_pct > 0)
      .sort((a, b) => b.qris_pct - a.qris_pct),
    shift_details: details.rows.map(({ total_rows, ...r }) => r),
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/* ───────────────────── SARAN STOK CUP (dari data riil) ───────────────────── */

export async function getStockAdvice(f) {
  const { rows } = await query(
    `WITH ${RECON_CTE}
     SELECT r.cart_id, r.cart_name,
            CASE WHEN EXTRACT(isodow FROM r.shift_date::date) >= 6 THEN 'weekend' ELSE 'weekday' END AS day_type,
            COUNT(*)::int AS shifts,
            ROUND(AVG(r.cup_dibawa),1)::float8 AS avg_dibawa,
            ROUND(AVG(r.cup_tercatat_sistem),1)::float8 AS avg_terjual,
            ROUND(AVG(r.cup_sisa),1)::float8 AS avg_sisa,
            CEIL(PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY r.cup_tercatat_sistem))::int AS p90_terjual,
            MAX(r.cup_tercatat_sistem)::int AS max_terjual,
            COUNT(*) FILTER (WHERE r.cup_sisa = 0)::int AS shifts_habis
       FROM recon r
      WHERE r.shift_status = 'selesai' AND r.cup_sisa IS NOT NULL
      GROUP BY 1,2,3 ORDER BY 1, 3`,
    params(f),
  );
  return {
    meta: meta(f),
    method:
      "Rekomendasi = persentil-90 cup terjual per shift (≈90% shift tidak kehabisan stok), dihitung dari data shift selesai pada periode terpilih.",
    advice: rows.map((r) => ({
      ...r,
      recommended_stock: r.p90_terjual,
      avg_waste_pct: r.avg_dibawa ? r1((r.avg_sisa / r.avg_dibawa) * 100) : 0,
      gap_vs_current: Math.round(r.avg_dibawa - r.p90_terjual),
    })),
  };
}
