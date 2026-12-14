// Uji grafik cadangan Asisten AI (tanpa database: data disuntik lewat deps).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildFallbackChart,
  detectTopic,
  monthsMentioned,
  wantsChart,
} from "../src/lib/aiChartFallback.js";

const forecast = JSON.parse(
  readFileSync(
    new URL("../src/mock/demand_forecast.json", import.meta.url),
    "utf8",
  ),
);
const deps = {
  period: async () => ({}),
  getSummary: async () => ({
    monthly_trend: [
      { month: "2026-08", revenue_idr: 173071000 },
      { month: "2026-09", revenue_idr: 181078000 },
      { month: "2026-10", revenue_idr: 183802000 },
    ],
    daily_trend: [],
    weekday_profile: [],
    kpi: { qris_share_pct: 60, cash_share_pct: 40 },
  }),
  getLocationsAndCarts: async () => ({
    cart_comparison: [
      { cart_name: "Gerobak A", total_revenue_idr: 10 },
      { cart_name: "Gerobak B", total_revenue_idr: 30 },
      { cart_name: "Gerobak C", total_revenue_idr: 0 },
    ],
  }),
  getPeakHours: async () => ({ heatmap: [] }),
  getTopMenus: async () => ({
    menus: [
      {
        menu_name: "A",
        qty_sold: 5,
        total_revenue_idr: 1,
        estimated_profit_idr: 1,
      },
      {
        menu_name: "B",
        qty_sold: 9,
        total_revenue_idr: 1,
        estimated_profit_idr: 1,
      },
    ],
  }),
  forecast: async () => forecast,
};

test("deteksi topik dan permintaan grafik", () => {
  assert.equal(wantsChart("Menu apa yang paling laris?"), false);
  assert.equal(wantsChart("grafik menu terlaris"), true);
  assert.equal(detectTopic("grafik omzet tiap gerobak"), "carts");
  assert.equal(detectTopic("grafik prediksi kebutuhan cup"), "forecast");
  assert.equal(detectTopic("grafik porsi qris dan tunai"), "payment");
  assert.deepEqual(monthsMentioned("omzet oktober dibanding agustus"), [
    "10",
    "08",
  ]);
});

test("perbandingan dua bulan hanya memuat bulan yang ditanyakan", async () => {
  const c = await buildFallbackChart(
    "grafik perbandingan omzet bulan agustus dengan oktober 2026",
    deps,
  );
  assert.deepEqual(
    c.items.map((i) => i.label),
    ["Agustus", "Oktober"],
  );
  assert.equal(c.items[1].value, 183802000);
  assert.equal(c.unit, "Rp");
});

test("gerobak diurutkan dari omzet terbesar dan yang nol dibuang", async () => {
  const c = await buildFallbackChart("grafik omzet tiap gerobak", deps);
  assert.deepEqual(
    c.items.map((i) => i.label),
    ["Gerobak B", "Gerobak A"],
  );
});

test("prediksi cup memuat 7 hari dengan dua seri Cerah/Hujan", async () => {
  const c = await buildFallbackChart("grafik prediksi kebutuhan cup", deps);
  assert.equal(c.type, "line");
  assert.equal(c.items.length, 7);
  assert.equal(typeof c.items[0].Cerah, "number");
  assert.equal(typeof c.items[0].Hujan, "number");
});

test("tanpa kata grafik / topik tak dikenali / data kosong / galat -> null", async () => {
  assert.equal(
    await buildFallbackChart("menu apa yang paling laris?", deps),
    null,
  );
  assert.equal(await buildFallbackChart("grafik cuaca besok", deps), null);
  assert.equal(
    await buildFallbackChart("grafik jam ramai", deps),
    null,
    "heatmap kosong",
  );
  const boom = {
    ...deps,
    getSummary: async () => {
      throw new Error("db mati");
    },
  };
  assert.equal(await buildFallbackChart("grafik omzet bulanan", boom), null);
});
