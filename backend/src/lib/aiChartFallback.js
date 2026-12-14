// Grafik cadangan untuk Asisten AI.
//
// Bila FastAPI (Tim AE) tidak mengirim `chart_data` padahal admin meminta grafik, Express membuatnya
// sendiri dari data dasbor (PostgreSQL / demand_forecast.json). Bentuk keluaran sama dengan yang dibaca
// frontend (lib/aiChart.js): { type, title, x_label, y_label, unit, source, items: [{ label, value | <seri> }] }.
// Jawaban AI tetap berasal dari AE; grafik ini hanya pelengkap visual dan diberi label sumbernya.
import { readFile } from "node:fs/promises";
import { resolvePeriod } from "./filters.js";
import {
  getSummary,
  getLocationsAndCarts,
  getPeakHours,
  getTopMenus,
} from "../services/analytics.js";

const SOURCE = "Data dasbor Kopi Sewu";
const MONTHS = [
  "januari",
  "februari",
  "maret",
  "april",
  "mei",
  "juni",
  "juli",
  "agustus",
  "september",
  "oktober",
  "november",
  "desember",
];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const wantsChart = (q) =>
  /grafik|chart|diagram|visual|bagan|plot|bandingkan|perbandingan|tren\b|trend/i.test(
    q,
  );

/** Urutan aturan penting: yang lebih spesifik lebih dulu. */
export function detectTopic(q) {
  const s = q.toLowerCase();
  if (/prediksi|ramal|forecast|kebutuhan cup|stok|siapkan|persiapkan/.test(s))
    return "forecast";
  if (/jam\b|ramai|peak|sibuk/.test(s)) return "peak";
  if (/qris|tunai|pembayaran|bayar/.test(s)) return "payment";
  if (/menu|laris|produk|kategori|minuman/.test(s)) return "menu";
  if (/gerobak|outlet|lokasi|cabang|armada/.test(s)) return "carts";
  if (
    /hari apa|akhir pekan|weekend|weekday|senin|selasa|rabu|kamis|jumat|sabtu|minggu\b/.test(
      s,
    )
  )
    return "weekday";
  if (/harian|per hari|tiap hari|setiap hari/.test(s)) return "daily";
  if (
    /omzet|pendapatan|penjualan|pemasukan|revenue|untung|laba|profit|transaksi|bulan|bulanan/.test(
      s,
    )
  )
    return "monthly";
  return null;
}

/** Nomor bulan (01..12) yang disebut di pertanyaan, urut kemunculan. */
export function monthsMentioned(q) {
  const s = q.toLowerCase();
  return MONTHS.map((m, i) => ({ m, i, at: s.indexOf(m) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => String(x.i + 1).padStart(2, "0"));
}

const metricOf = (s) =>
  /untung|laba|profit/.test(s)
    ? { key: "estimated_profit_idr", word: "Untung kotor", unit: "Rp" }
    : /transaksi/.test(s)
      ? { key: "transactions", word: "Jumlah transaksi", unit: "transaksi" }
      : /\bcup\b|terjual/.test(s)
        ? { key: "cups_sold", word: "Cup terjual", unit: "cup" }
        : { key: "revenue_idr", word: "Omzet", unit: "Rp" };

const chart = (c) => ({ source: SOURCE, ...c });

async function monthly(q, d) {
  const { monthly_trend: rows = [] } = await d.getSummary(await d.period());
  if (!rows.length) return null;
  const want = monthsMentioned(q);
  const picked =
    want.length >= 2
      ? rows.filter((r) => want.includes(r.month.slice(5, 7)))
      : rows;
  if (!picked.length) return null;
  const k = metricOf(q.toLowerCase());
  const names = picked.map((r) => cap(MONTHS[Number(r.month.slice(5, 7)) - 1]));
  const year = picked[0].month.slice(0, 4);
  return chart({
    type: /tren|trend/i.test(q) && picked.length > 2 ? "line" : "bar",
    title:
      want.length >= 2
        ? `Perbandingan ${k.word} ${names.join(" vs ")} ${year}`
        : `${k.word} per Bulan`,
    x_label: "Bulan",
    y_label: k.unit === "Rp" ? `${k.word} (Rp)` : k.word,
    unit: k.unit,
    items: picked.map((r, i) => ({ label: names[i], value: r[k.key] })),
  });
}

async function daily(q, d) {
  const { daily_trend: rows = [] } = await d.getSummary(await d.period());
  if (!rows.length) return null;
  const k = metricOf(q.toLowerCase());
  const key =
    k.key === "cups_sold"
      ? "cups_sold"
      : k.key === "transactions"
        ? "transactions"
        : k.key;
  return chart({
    type: "line",
    title: `${k.word} Harian`,
    x_label: "Tanggal",
    y_label: k.unit === "Rp" ? `${k.word} (Rp)` : k.word,
    unit: k.unit,
    items: rows.map((r) => ({
      label: `${Number(r.date.slice(8))}/${Number(r.date.slice(5, 7))}`,
      value: r[key] ?? 0,
    })),
  });
}

async function weekday(q, d) {
  const { weekday_profile: rows = [] } = await d.getSummary(await d.period());
  if (!rows.length) return null;
  return chart({
    type: "bar",
    title: "Rata-rata Omzet per Hari dalam Seminggu",
    y_label: "Omzet (Rp)",
    unit: "Rp",
    items: rows.map((r) => ({ label: r.day, value: r.avg_revenue_idr })),
  });
}

async function carts(q, d) {
  const { cart_comparison: rows = [] } = await d.getLocationsAndCarts(
    await d.period(),
  );
  const items = rows
    .filter((r) => r.total_revenue_idr > 0)
    .sort((a, b) => b.total_revenue_idr - a.total_revenue_idr)
    .map((r) => ({ label: r.cart_name, value: r.total_revenue_idr }));
  return items.length
    ? chart({
        type: "bar",
        title: "Perbandingan Pendapatan Gerobak & Outlet",
        y_label: "Omzet (Rp)",
        unit: "Rp",
        items,
      })
    : null;
}

async function menu(q, d) {
  const s = q.toLowerCase();
  const { menus = [] } = await d.getTopMenus(await d.period(), "ALL");
  const byRev = /omzet|pendapatan/.test(s);
  const byProfit = /untung|laba|profit/.test(s);
  const key = byProfit
    ? "estimated_profit_idr"
    : byRev
      ? "total_revenue_idr"
      : "qty_sold";
  const top = [...menus]
    .sort((a, b) => b[key] - a[key])
    .slice(0, 5)
    .filter((m) => m[key] > 0);
  if (!top.length) return null;
  const isRp = key !== "qty_sold";
  return chart({
    type: "bar",
    title: byProfit
      ? "5 Menu dengan Untung Kotor Tertinggi"
      : byRev
        ? "5 Menu dengan Omzet Tertinggi"
        : "5 Menu Terlaris (jumlah terjual)",
    y_label: isRp ? "Rp" : "Terjual",
    unit: isRp ? "Rp" : "porsi",
    items: top.map((m) => ({ label: m.menu_name, value: m[key] })),
  });
}

async function payment(q, d) {
  const { kpi } = await d.getSummary(await d.period());
  if (!kpi || !(kpi.qris_share_pct + kpi.cash_share_pct > 0)) return null;
  return chart({
    type: "pie",
    title: "Porsi Pembayaran QRIS vs Tunai",
    y_label: "Persen",
    unit: "%",
    items: [
      { label: "QRIS", value: kpi.qris_share_pct },
      { label: "Tunai", value: kpi.cash_share_pct },
    ],
  });
}

async function peak(q, d) {
  const { heatmap = [] } = await d.getPeakHours(await d.period());
  const byHour = new Map();
  for (const r of heatmap) {
    const w = r.active_shift_hours || 0;
    const a = byHour.get(r.hour) ?? { w: 0, v: 0 };
    a.w += w;
    a.v += w * r.avg_cups_per_shift_hour;
    byHour.set(r.hour, a);
  }
  const items = [...byHour.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([, a]) => a.w > 0)
    .map(([h, a]) => ({
      label: `${String(h).padStart(2, "0")}:00`,
      value: Math.round((a.v / a.w) * 100) / 100,
    }));
  return items.length
    ? chart({
        type: "bar",
        title: "Rata-rata Cup Terjual per Jam",
        x_label: "Jam",
        y_label: "Cup per jam",
        unit: "cup",
        items,
      })
    : null;
}

async function forecast(q, d) {
  const j = await d.forecast();
  const days = j?.forecast_next_7_days ?? [];
  if (!days.length) return null;
  return chart({
    type: "line",
    title: `Prediksi Kebutuhan Cup ${days.length} Hari ke Depan`,
    x_label: "Tanggal",
    y_label: "Cup",
    unit: "cup",
    source: "Model prediksi kebutuhan cup (demand_forecast)",
    items: days.map((r) => ({
      label: `${String(r.day_name).slice(0, 3)} ${Number(r.date.slice(8))}/${Number(r.date.slice(5, 7))}`,
      Cerah: r.total_predicted_cups_cerah,
      Hujan: r.total_predicted_cups_hujan,
    })),
  });
}

const TOPICS = {
  forecast,
  peak,
  payment,
  menu,
  carts,
  weekday,
  daily,
  monthly,
};

const defaultDeps = {
  period: () => resolvePeriod({}),
  getSummary,
  getLocationsAndCarts,
  getPeakHours,
  getTopMenus,
  forecast: async () =>
    JSON.parse(
      await readFile(
        new URL("../mock/demand_forecast.json", import.meta.url),
        "utf8",
      ),
    ),
};

/** Mengembalikan chart_data, atau null bila tidak diminta / topik tak dikenali / data kosong / terjadi galat. */
export async function buildFallbackChart(question, deps = defaultDeps) {
  try {
    if (!wantsChart(question)) return null;
    const topic = detectTopic(question);
    return topic ? await TOPICS[topic](question, deps) : null;
  } catch (e) {
    console.warn(`[ai] grafik cadangan gagal: ${e.message}`);
    return null;
  }
}
