import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { query, withTransaction, retryOnConflict } from "../db/pool.js";
import { now } from "../lib/clock.js";
import { httpError } from "../lib/httpError.js";
import {
  parseBody,
  int,
  optInt,
  optOneOf,
  num,
  optNum,
} from "../lib/validate.js";
import { publish } from "../lib/cartHub.js";
import {
  wibParts,
  closingInfo,
  nextSeqId,
  plusMinute,
  summarize,
  reconcile,
  stockOf,
} from "../lib/staffRules.js";
import {
  SHIFT_COLS,
  findActiveShift,
  closeStaleShifts,
  shiftTransactions,
} from "../lib/shiftQueries.js";

// Siklus shift harian staf (semua butuh token role staff; pemasangan di routes/index.js).
//   GET  /api/v1/shifts/current   status shift + jam closing + info gerobak
//   POST /api/v1/shifts/start     "Mulai Jualan"  { cup_dibawa, weather? }
//   POST /api/v1/shifts/end       "Selesai Shift" { setoran_tunai_fisik?, mutasi_qris_aktual? }
//                                 sisa cup/botol dihitung server (dibawa - terjual), input klien diabaikan
const router = Router();

const startSchema = z.object({
  botol_dibawa: optInt("Jumlah botol dibawa", 0, 500),
  mode_operasi: optOneOf("Mode operasi", ["tetap", "mangkal", "keliling"]),
  cup_dibawa: int("Jumlah cup dibawa", 1, 500),
  weather: optOneOf("Cuaca", ["Cerah", "Berawan", "Hujan"]),
  latitude: optNum("Latitude", -11.5, 6.5),
  longitude: optNum("Longitude", 94.5, 141.5),
});

const endSchema = z.object({
  setoran_tunai_fisik: optInt("Setoran tunai", 0, 1_000_000_000),
  mutasi_qris_aktual: optInt("Mutasi QRIS", 0, 1_000_000_000),
});

// ---- lokasi live ----
// Kotak kasar wilayah Indonesia: menolak koordinat sampah (0,0), salah tanda, dll.
const locSchema = z.object({
  latitude: num("Latitude", -11.5, 6.5),
  longitude: num("Longitude", 94.5, 141.5),
  accuracy: optNum("Akurasi", 0, 1_000_000),
});
export const MAX_ACCURACY_M = 300; // GPS ponsel biasanya 5–30 m; di atas ini biasanya tebakan jaringan/IP
const MIN_GAP_MS = 2000; // batas kiriman per gerobak agar DB & peta tidak dibanjiri
const lastAccepted = new Map();
const round6 = (n) => Math.round(n * 1e6) / 1e6;

export const CART_BLOCKED_MSG =
  "Izin berjualan gerobak ini dicabut admin. Anda tidak dapat berjualan. Jika keberatan, hubungi pemilik atau admin.";

async function getCart(q, cartId) {
  const { rows } = await q(
    `SELECT c.cart_id, c.cart_name, c.default_mode, c.cup_capacity, c.unit_type,
            c.home_location_id, c.is_authorized, l.location_name AS home_location_name
       FROM carts c LEFT JOIN locations l ON l.location_id = c.home_location_id
      WHERE c.cart_id = $1`,
    [cartId],
  );
  return rows[0] ?? null;
}

async function resolveShiftLocation(q, cart, { latitude, longitude }) {
  if (cart.home_location_id && cart.home_location_name) {
    return cart.home_location_id;
  }
  if (cart.unit_type === "outlet_tetap") {
    throw httpError(
      400,
      "LOCATION_NOT_CONFIGURED",
      "Lokasi outlet tetap belum diatur di database.",
    );
  }
  if (latitude == null || longitude == null) {
    throw httpError(
      400,
      "GPS_REQUIRED",
      "Aktifkan lokasi perangkat sebelum memulai shift.",
    );
  }
  const { rows } = await q(
    `SELECT location_id, latitude, longitude FROM locations`,
  );
  if (!rows.length) {
    throw httpError(
      503,
      "LOCATION_CATALOG_EMPTY",
      "Data lokasi belum tersedia. Hubungi admin.",
    );
  }
  const radians = (value) => (value * Math.PI) / 180;
  const distance = (location) => {
    const lat = Number(location.latitude);
    const lng = Number(location.longitude);
    const dLat = radians(lat - latitude);
    const dLng = radians(lng - longitude);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(latitude)) *
        Math.cos(radians(lat)) *
        Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.asin(Math.sqrt(h));
  };
  return rows.reduce((nearest, location) =>
    !nearest || distance(location) < distance(nearest) ? location : nearest,
  ).location_id;
}

/** Jumlah pengajuan pembatalan yang belum diputuskan admin untuk satu shift.
 *  Hanya informasi: bila tabel belum ada / query gagal, hasilnya 0 dan alur shift tidak terganggu.
 *  Dipanggil DI LUAR transaksi DB (query gagal di dalam transaksi akan membatalkan seluruhnya). */
async function pendingVoidCount(shiftId) {
  try {
    const { rows } = await query(
      `SELECT COUNT(*)::int AS n FROM transaction_void_requests
        WHERE shift_id = $1 AND status = 'pending'`,
      [shiftId],
    );
    return rows[0]?.n ?? 0;
  } catch (e) {
    console.warn(`[shifts] Pengajuan void tidak terbaca: ${e.message}`);
    return 0;
  }
}

router.get("/current", async (req, res, next) => {
  try {
    const t = now();
    const w = wibParts(t);
    const closedN = await closeStaleShifts(
      query,
      req.staff.cart_id,
      w.date,
      env.staffClosingTime,
    );
    if (closedN) publish();
    const [shift, cart] = await Promise.all([
      findActiveShift(query, req.staff.cart_id),
      getCart(query, req.staff.cart_id),
    ]);
    res.json({
      server_time: t.toISOString(),
      wib: { date: w.date, time: w.time.slice(0, 5) },
      closing: closingInfo(w, env.staffClosingTime),
      cart,
      shift: shift && {
        ...shift,
        stok: stockOf(shift, await shiftTransactions(query, shift.shift_id)),
        pending_void_count: await pendingVoidCount(shift.shift_id),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.post("/start", async (req, res, next) => {
  try {
    const body = parseBody(startSchema, req.body);
    const out = await retryOnConflict(() =>
      withTransaction(async (q) => {
        const w = wibParts(now());
        const closing = closingInfo(w, env.staffClosingTime);
        if (closing.is_closed) {
          throw httpError(
            409,
            "DAY_CLOSED",
            `Sudah lewat jam closing (${closing.closing_time}). Shift baru tidak bisa dimulai.`,
          );
        }
        const cartId = req.staff.cart_id;
        await closeStaleShifts(q, cartId, w.date, env.staffClosingTime);
        if (await findActiveShift(q, cartId)) {
          throw httpError(
            409,
            "SHIFT_ALREADY_ACTIVE",
            "Shift Anda masih berjalan. Selesaikan dulu sebelum memulai yang baru.",
          );
        }
        const cart = await getCart(q, cartId);
        if (!cart)
          throw httpError(400, "VALIDATION_ERROR", "Gerobak tidak ditemukan");
        if (cart.is_authorized === false) {
          throw httpError(403, "CART_BLOCKED", CART_BLOCKED_MSG);
        }
        const locationId = await resolveShiftLocation(q, cart, body);
        const hasGps =
          cart.unit_type !== "outlet_tetap" &&
          body.latitude != null &&
          body.longitude != null;
        const modeOperasi =
          cart.unit_type === "outlet_tetap"
            ? "tetap"
            : (body.mode_operasi ?? cart.default_mode);

        const prefix = `SHF-${w.date.replaceAll("-", "")}-`;
        const last = await q(
          `SELECT shift_id FROM shifts WHERE shift_id LIKE $1 ORDER BY shift_id DESC LIMIT 1`,
          [`${prefix}%`],
        );
        const shiftId = nextSeqId(prefix, last.rows[0]?.shift_id, 4);

        await q(
          `INSERT INTO shifts (shift_id, shift_date, cart_id, staff_user_id, location_id,
                               mode_operasi, start_time, weather, cup_dibawa, botol_dibawa, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'aktif')`,
          [
            shiftId,
            w.date,
            cartId,
            req.staff.user_id,
            locationId,
            modeOperasi,
            w.ts,
            body.weather,
            body.cup_dibawa,
            body.botol_dibawa ?? 0,
          ],
        );
        await q(
          `UPDATE carts SET is_active = TRUE, current_location_id = $2,
                  current_latitude = $3, current_longitude = $4, last_updated_at = NOW()
            WHERE cart_id = $1`,
          [
            cartId,
            locationId,
            hasGps ? round6(body.latitude) : null,
            hasGps ? round6(body.longitude) : null,
          ],
        );
        const { rows } = await q(
          `SELECT ${SHIFT_COLS} FROM shifts WHERE shift_id = $1`,
          [shiftId],
        );
        return { shift: rows[0], closing };
      }),
    );
    publish();
    res.status(201).json(out);
  } catch (e) {
    next(e);
  }
});

router.post("/end", async (req, res, next) => {
  try {
    const body = parseBody(endSchema, req.body);
    const out = await withTransaction(async (q) => {
      const w = wibParts(now());
      const cartId = req.staff.cart_id;
      await closeStaleShifts(q, cartId, w.date, env.staffClosingTime);
      const active = await findActiveShift(q, cartId, { lock: true });
      if (!active) {
        throw httpError(
          409,
          "NO_ACTIVE_SHIFT",
          "Tidak ada shift aktif untuk diselesaikan.",
        );
      }
      const sold = await shiftTransactions(q, active.shift_id);
      const stok = stockOf(active, sold);
      let endTs = w.ts;
      if (endTs <= active.start_time.slice(0, 19)) {
        endTs = plusMinute(active.start_time.slice(0, 19));
      }
      await q(
        `UPDATE shifts SET status = 'selesai', end_time = $2, cup_sisa = $3,
                setoran_tunai_fisik = $4, mutasi_qris_aktual = $5, botol_sisa = $6
          WHERE shift_id = $1`,
        [
          active.shift_id,
          endTs,
          stok.cup_sisa,
          body.setoran_tunai_fisik,
          body.mutasi_qris_aktual,
          stok.botol_sisa,
        ],
      );
      await q(
        `UPDATE carts SET is_active = FALSE, current_latitude = NULL, current_longitude = NULL,
                last_updated_at = NOW() WHERE cart_id = $1`,
        [cartId],
      );
      const { rows } = await q(
        `SELECT ${SHIFT_COLS} FROM shifts WHERE shift_id = $1`,
        [active.shift_id],
      );
      return {
        shift: rows[0],
        summary: summarize(sold),
        reconciliation: reconcile(rows[0], sold),
        locked: true,
      };
    });
    publish();
    res.json({
      ...out,
      pending_void_count: await pendingVoidCount(out.shift.shift_id),
    });
  } catch (e) {
    next(e);
  }
});

// POST /shifts/location { latitude, longitude, accuracy? }
// Posisi GPS perangkat staf -> carts.current_* -> langsung disiarkan ke peta customer.
// Hanya bila shift aktif dan belum lewat jam closing. Izin admin hanya mengatur visibilitas peta.
router.post("/location", async (req, res, next) => {
  try {
    const b = parseBody(locSchema, req.body);
    if (b.accuracy !== null && b.accuracy > MAX_ACCURACY_M) {
      throw httpError(
        422,
        "LOW_ACCURACY",
        `Sinyal GPS kurang akurat (±${Math.round(b.accuracy)} m). Pindah ke tempat terbuka lalu coba lagi.`,
      );
    }
    const t = now();
    const cartId = req.staff.cart_id;
    const prev = lastAccepted.get(cartId);
    if (prev !== undefined && t.getTime() - prev < MIN_GAP_MS) {
      return res.json({ accepted: false, reason: "TOO_FAST" });
    }
    const closing = closingInfo(wibParts(t), env.staffClosingTime);
    if (closing.is_closed) {
      throw httpError(
        409,
        "DAY_CLOSED",
        `Sudah lewat jam closing (${closing.closing_time}). Lokasi tidak lagi dibagikan.`,
      );
    }
    await withTransaction(async (q) => {
      const { rows: cartRows } = await q(
        `SELECT unit_type FROM carts WHERE cart_id = $1`,
        [cartId],
      );
      const cart = cartRows[0];
      if (!cart) throw httpError(404, "NOT_FOUND", "Gerobak tidak ditemukan");
      if (cart.unit_type === "outlet_tetap") {
        throw httpError(
          409,
          "LOCATION_FIXED",
          "Lokasi outlet tetap dan tidak memakai GPS gerobak.",
        );
      }
      const { rows: activeShifts } = await q(
        `SELECT shift_id FROM shifts
          WHERE cart_id = $1 AND status = 'aktif'
          LIMIT 1`,
        [cartId],
      );
      if (!activeShifts.length) {
        throw httpError(
          409,
          "NO_ACTIVE_SHIFT",
          "Mulai shift dulu untuk membagikan lokasi.",
        );
      }
      await q(
        `UPDATE carts SET current_latitude = $2, current_longitude = $3, last_updated_at = NOW()
          WHERE cart_id = $1`,
        [cartId, round6(b.latitude), round6(b.longitude)],
      );
    });
    lastAccepted.set(cartId, t.getTime());
    publish();
    res.json({ accepted: true, updated_at: t.toISOString() });
  } catch (e) {
    next(e);
  }
});

export default router;
