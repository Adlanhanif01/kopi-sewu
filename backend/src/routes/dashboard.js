import { Router } from "express";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";
import { resolvePeriod, parse, dataRange } from "../lib/filters.js";
import { query } from "../db/pool.js";
import { RECON_STATUSES } from "../lib/recon.js";
import {
  getSummary,
  getLocationsAndCarts,
  getPeakHours,
  getTopMenus,
  getReconciliation,
  getStockAdvice,
} from "../services/analytics.js";

// Seluruh endpoint di sini membaca PostgreSQL (agregasi SQL), bukan JSON mock.
// Filter bersama: ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&cart_id=ALL|CRT-xx
// Kontrak bentuk respons: docs/handoff-ds/04_kontrak_data_dan_handoff_fs_ae.md (+ field tambahan, tidak ada yang dihapus).
const router = Router();
const wrap = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req, await resolvePeriod(req.query)));
  } catch (e) {
    next(e);
  }
};

// Rentang tanggal data + daftar gerobak (untuk filter periode di UI)
router.get("/range", async (req, res, next) => {
  try {
    const [range, carts] = await Promise.all([
      dataRange(),
      query("SELECT cart_id, cart_name FROM carts ORDER BY cart_id"),
    ]);
    res.json({ ...range, carts: carts.rows });
  } catch (e) {
    next(e);
  }
});

router.get(
  "/summary",
  wrap((req, f) => getSummary(f)),
);
router.get(
  "/locations-and-carts",
  wrap((req, f) => getLocationsAndCarts(f)),
);
router.get(
  "/peak-hours",
  wrap((req, f) => getPeakHours(f)),
);
router.get(
  "/top-menus",
  wrap((req, f) => {
    const { category } = parse(
      z.object({
        category: z.enum(["ALL", "Kopi", "Non Kopi", "Botolan"]).default("ALL"),
      }),
      req.query,
    );
    return getTopMenus(f, category);
  }),
);
router.get(
  "/stock-advice",
  wrap((req, f) => getStockAdvice(f)),
);

const reconQuery = z.object({
  status: z.enum(RECON_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  sort: z
    .enum(["date_desc", "date_asc", "cup_diff", "cash_diff"])
    .default("date_desc"),
});
router.get(
  "/reconciliation",
  wrap((req, f) => getReconciliation(f, parse(reconQuery, req.query))),
);

// Proyeksi 7 hari dari MODEL ML tim DS (Ridge Regression). Ini keluaran model terlatih (artefak), bukan agregasi DB,
// jadi dibaca dari berkas hasil model. Periksa meta.generated_at / training_period sebelum dipakai.
const forecastFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../mock/demand_forecast.json",
);
router.get("/forecast", async (req, res, next) => {
  try {
    res.type("json").send(await readFile(forecastFile, "utf8"));
  } catch (e) {
    next(e);
  }
});

export default router;
