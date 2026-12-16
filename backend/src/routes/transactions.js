import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { query, withTransaction, retryOnConflict } from "../db/pool.js";
import { now } from "../lib/clock.js";
import { httpError } from "../lib/httpError.js";
import { parseBody, oneOf, optOneOf } from "../lib/validate.js";
import {
  wibParts,
  closingInfo,
  lockState,
  nextSeqId,
  addDays,
  isRealDate,
  parseItems,
  planNewLines,
  planEdit,
  summarize,
  assertStock,
} from "../lib/staffRules.js";
import {
  SHIFT_COLS,
  closeStaleShifts,
  findActiveShift,
  shiftTransactions,
} from "../lib/shiftQueries.js";
import { CART_BLOCKED_MSG } from "./shifts.js";
import { queueSpreadsheetSync } from "../lib/spreadsheetSync.js";

// Transaksi harian staf. Semua rute butuh token role staff dan HANYA menyentuh gerobak
// milik staf itu (assigned_cart_id dari DB).
//   POST   /api/v1/transactions        simpan transaksi (1 request = 1..n baris, 1 baris/menu)
//   GET    /api/v1/transactions?date=  riwayat satu hari (default hari ini) + status kunci
//   GET    /api/v1/transactions/notifications  pemberitahuan staf: shift berakhir + keputusan admin (3 hari terakhir)
//   POST   /api/v1/transactions/:id/void  ajukan pembatalan (diputuskan admin)
//   POST   /api/v1/transactions/:id/edit  ajukan perubahan menu/jumlah/pembayaran (diputuskan admin)
// Kunci dihitung di SERVER pada setiap request (lihat lib/staffRules.js -> lockState).
const router = Router();
const PAYMENTS = ["Tunai", "QRIS"];

const createSchema = z.object({
  mode: optOneOf("Mode", ["satuan", "batch"]),
  payment_method: oneOf("Metode pembayaran", PAYMENTS),
});

// Sengaja TIDAK menyertakan hpp_asumsi_total / staff_user_id (data internal).
const TX_COLS = `t.transaction_id, t.shift_id, t.transaction_timestamp::text AS ts, t.cart_id,
  t.location_id, t.menu_id, t.menu_name, t.category, t.unit_type, t.qty, t.unit_price,
  t.total_price, t.hpp_asumsi_total, t.payment_method, t.order_type, s.status AS shift_status`;
const TX_FROM = `FROM transactions t JOIN shifts s ON s.shift_id = t.shift_id`;

function present(r, w) {
  const lock = lockState(
    { txDate: r.ts.slice(0, 10), shiftStatus: r.shift_status },
    w,
    env.staffClosingTime,
  );
  return {
    transaction_id: r.transaction_id,
    shift_id: r.shift_id,
    time: r.ts.slice(11, 16),
    timestamp: r.ts.slice(0, 19),
    location_id: r.location_id,
    menu_id: r.menu_id,
    menu_name: r.menu_name,
    category: r.category,
    unit_type: r.unit_type,
    qty: r.qty,
    unit_price: r.unit_price,
    total_price: r.total_price,
    payment_method: r.payment_method,
    order_type: r.order_type,
    shift_status: r.shift_status,
    editable: lock.editable,
    lock_reason: lock.reason,
    lock_message: lock.message,
  };
}

async function loadMenu(q) {
  const { rows } = await q(
    `SELECT menu_id, menu_name, category, unit_type, price, hpp_asumsi, is_available FROM menu`,
  );
  return Object.fromEntries(rows.map((m) => [m.menu_id, m]));
}

/** Ambil transaksi milik gerobak staf, lalu pastikan belum terkunci. 404 bila bukan miliknya. */
async function loadEditable(q, id, cartId, w) {
  const { rows } = await q(
    `SELECT ${TX_COLS} ${TX_FROM} WHERE t.transaction_id = $1 AND t.cart_id = $2`,
    [id, cartId],
  );
  const tx = rows[0];
  if (!tx) throw httpError(404, "NOT_FOUND", "Transaksi tidak ditemukan");
  const lock = lockState(
    { txDate: tx.ts.slice(0, 10), shiftStatus: tx.shift_status },
    w,
    env.staffClosingTime,
  );
  if (!lock.editable) throw httpError(403, "TX_LOCKED", lock.message);
  return tx;
}

// ---------------------------------------------------------------- POST
router.post("/", async (req, res, next) => {
  try {
    const body = parseBody(createSchema, req.body);
    const items = parseItems(req.body?.items);

    const out = await retryOnConflict(() =>
      withTransaction(async (q) => {
        const w = wibParts(now());
        const cartId = req.staff.cart_id;
        const closing = closingInfo(w, env.staffClosingTime);
        if (closing.is_closed) {
          throw httpError(
            409,
            "DAY_CLOSED",
            `Sudah lewat jam closing (${closing.closing_time}). Transaksi baru tidak bisa disimpan.`,
          );
        }
        const auth = await q(
          `SELECT is_authorized FROM carts WHERE cart_id = $1`,
          [cartId],
        );
        if (auth.rows[0]?.is_authorized === false) {
          throw httpError(403, "CART_BLOCKED", CART_BLOCKED_MSG);
        }
        await closeStaleShifts(q, cartId, w.date, env.staffClosingTime);
        const shift = await findActiveShift(q, cartId, { lock: true });
        if (!shift) {
          throw httpError(
            409,
            "NO_ACTIVE_SHIFT",
            "Mulai shift dulu sebelum mencatat transaksi.",
          );
        }
        const lines = planNewLines(items, await loadMenu(q));
        const sold = await shiftTransactions(q, shift.shift_id);
        assertStock(shift, sold, [...sold, ...lines]);
        const last = await q(
          `SELECT transaction_id FROM transactions
            WHERE transaction_id LIKE 'TRX-%' ORDER BY transaction_id DESC LIMIT 1`,
        );
        let lastId = last.rows[0]?.transaction_id ?? null;
        // Semua baris disimpan dalam SATU query (bukan satu per menu) agar rekap batch cepat.
        const ids = [];
        const values = [];
        for (const l of lines) {
          const id = nextSeqId("TRX-", lastId, 6);
          lastId = id;
          ids.push(id);
          values.push([
            id,
            shift.shift_id,
            req.staff.user_id,
            w.ts,
            cartId,
            shift.location_id,
            l.menu_id,
            l.menu_name,
            l.category,
            l.unit_type,
            l.qty,
            l.unit_price,
            l.total_price,
            l.hpp_asumsi_total,
            body.payment_method,
            l.order_type,
          ]);
        }
        const rowsSql = values
          .map(
            (v, i) =>
              `(${v.map((_, j) => `$${i * v.length + j + 1}`).join(",")})`,
          )
          .join(",");
        await q(
          `INSERT INTO transactions
             (transaction_id, shift_id, staff_user_id, transaction_timestamp, cart_id, location_id,
              menu_id, menu_name, category, unit_type, qty, unit_price, total_price,
              hpp_asumsi_total, payment_method, order_type)
           VALUES ${rowsSql}`,
          values.flat(),
        );
        for (const id of ids) await queueSpreadsheetSync(q, id);
        return {
          transaction_id: ids[0],
          transaction_ids: ids,
          shift_id: shift.shift_id,
          total_qty: lines.reduce((a, l) => a + l.qty, 0),
          total_price: lines.reduce((a, l) => a + l.total_price, 0),
        };
      }),
    );
    res.status(201).json(out);
  } catch (e) {
    next(e);
  }
});

// ----------------------------------------------------------------- GET
router.get("/", async (req, res, next) => {
  try {
    const t = now();
    const w = wibParts(t);
    const date = req.query.date ?? w.date;
    if (!isRealDate(date)) {
      throw httpError(
        400,
        "VALIDATION_ERROR",
        "Tanggal harus berformat YYYY-MM-DD",
      );
    }
    const cartId = req.staff.cart_id;
    await closeStaleShifts(query, cartId, w.date, env.staffClosingTime);

    const [txs, shifts] = await Promise.all([
      query(
        `SELECT ${TX_COLS} ${TX_FROM}
          WHERE t.cart_id = $1 AND t.transaction_timestamp >= $2 AND t.transaction_timestamp < $3
          ORDER BY t.transaction_timestamp DESC, t.transaction_id DESC`,
        [cartId, `${date} 00:00:00`, `${addDays(date, 1)} 00:00:00`],
      ),
      query(
        `SELECT ${SHIFT_COLS} FROM shifts WHERE cart_id = $1 AND shift_date = $2 ORDER BY start_time`,
        [cartId, date],
      ),
    ]);
    // Info "menunggu pembatalan" bersifat tambahan: kegagalannya tidak boleh menjatuhkan riwayat.
    let waiting = new Map();
    try {
      const pending = await query(
        `SELECT * FROM transaction_void_requests WHERE cart_id = $1 AND status = 'pending'`,
        [cartId],
      );
      waiting = new Map(
        pending.rows.map((r) => [r.transaction_id, r.request_type ?? "void"]),
      );
    } catch (e) {
      console.warn(
        `[transactions] Pengajuan void tidak terbaca (${e.code === "42P01" ? "tabel belum ada, jalankan database/supabase_apply_pending.sql" : e.message}); riwayat tetap ditampilkan.`,
      );
    }
    const rows = txs.rows.map((r) => ({
      ...present(r, w),
      void_pending: waiting.get(r.transaction_id) === "void",
      pending_request: waiting.get(r.transaction_id) ?? null, // "void" | "edit" | null
    }));
    const byShift = new Map();
    for (const r of txs.rows) {
      if (!byShift.has(r.shift_id)) byShift.set(r.shift_id, []);
      byShift.get(r.shift_id).push(r);
    }
    res.json({
      date,
      is_today: date === w.date,
      server_time: t.toISOString(),
      closing: closingInfo(w, env.staffClosingTime),
      summary: summarize(txs.rows),
      shifts: shifts.rows.map((s) => ({
        ...s,
        summary: summarize(byShift.get(s.shift_id) ?? []),
      })),
      rows,
    });
  } catch (e) {
    next(e);
  }
});

// -------------------------------------------------------- NOTIFICATIONS
// Pemberitahuan untuk rider, dihitung dari data yang sudah ada (tanpa tabel baru):
//  - shift milik gerobaknya yang sudah berakhir (manual atau otomatis di jam closing)
//  - pengajuan batal/ubah yang sudah diputuskan admin
// Status "sudah dibaca" disimpan di perangkat rider, bukan di server.
router.get("/notifications", async (req, res, next) => {
  try {
    const t = now();
    const w = wibParts(t);
    const cartId = req.staff.cart_id;
    await closeStaleShifts(query, cartId, w.date, env.staffClosingTime);
    const items = [];

    const shifts = await query(
      `SELECT shift_id, end_time::text AS end_time, cup_sisa FROM shifts
        WHERE cart_id = $1 AND status = 'selesai' AND end_time IS NOT NULL AND shift_date >= $2
        ORDER BY end_time DESC LIMIT 10`,
      [cartId, addDays(w.date, -2)],
    );
    for (const s of shifts.rows) {
      const end = String(s.end_time).slice(0, 19);
      items.push({
        id: `shift:${s.shift_id}`,
        kind: "shift_ended",
        auto: s.cup_sisa === null,
        time: end.slice(11, 16),
        at: `${end.replace(" ", "T")}+07:00`,
      });
    }

    try {
      const since = new Date(t.getTime() - 3 * 86_400_000).toISOString();
      const reqs = await query(
        `SELECT * FROM transaction_void_requests
          WHERE cart_id = $1 AND status IN ('approved', 'rejected') AND decided_at >= $2
          ORDER BY decided_at DESC LIMIT 20`,
        [cartId, since],
      );
      for (const r of reqs.rows) {
        items.push({
          id: `req:${r.request_id}`,
          kind: "request_decided",
          type: r.request_type ?? "void", // "void" | "edit"
          status: r.status, // "approved" | "rejected"
          detail: r.detail,
          reason: r.reason,
          at: new Date(r.decided_at).toISOString(),
        });
      }
    } catch (e) {
      console.warn(
        `[notifications] Keputusan admin tidak terbaca: ${e.message}`,
      );
    }

    items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    let authorized = null;
    try {
      const c = await query(
        `SELECT is_authorized FROM carts WHERE cart_id = $1`,
        [cartId],
      );
      authorized = c.rows[0]?.is_authorized ?? null;
    } catch {
      /* abaikan: hanya informasi tambahan */
    }
    res.json({
      server_time: t.toISOString(),
      cart_authorized: authorized,
      items: items.slice(0, 30),
    });
  } catch (e) {
    next(e);
  }
});

// ---------------------------------------------------------------- VOID
// Staf tidak bisa mengubah/menghapus transaksi; hanya mengajukan pembatalan ke admin.
router.post("/:id/void", async (req, res, next) => {
  try {
    const reason = String(req.body?.reason ?? "")
      .trim()
      .slice(0, 200);
    if (reason.length < 5)
      throw httpError(400, "VALIDATION_ERROR", "Tulis alasan minimal 5 huruf");
    await withTransaction(async (q) => {
      await findActiveShift(q, req.staff.cart_id, { lock: true });
      const tx = await loadEditable(
        q,
        req.params.id,
        req.staff.cart_id,
        wibParts(now()),
      );
      const open = await q(
        `SELECT request_id FROM transaction_void_requests WHERE transaction_id = $1 AND status = 'pending'`,
        [tx.transaction_id],
      );
      if (open.rows.length)
        throw httpError(
          409,
          "ALREADY_REQUESTED",
          "Sudah diajukan, menunggu admin.",
        );
      await q(
        `INSERT INTO transaction_void_requests (transaction_id, shift_id, cart_id, detail, reason, requested_by)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          tx.transaction_id,
          tx.shift_id,
          req.staff.cart_id,
          `${tx.qty}× ${tx.menu_name}, Rp${tx.total_price.toLocaleString("id-ID")}, ${tx.payment_method}`,
          reason,
          req.staff.user_id,
        ],
      );
    });
    res.status(201).json({ status: "pending" });
  } catch (e) {
    next(e);
  }
});

// ---------------------------------------------------------------- EDIT
// Staf tidak mengubah transaksi langsung: perubahan diajukan dulu, baru berlaku setelah admin setuju.
// Data final dihitung ulang server dari tabel menu saat disetujui; yang disimpan di sini hanya usulan.
router.post("/:id/edit", async (req, res, next) => {
  try {
    const reason = String(req.body?.reason ?? "")
      .trim()
      .slice(0, 200);
    if (reason.length < 5)
      throw httpError(400, "VALIDATION_ERROR", "Tulis alasan minimal 5 huruf");
    const patch = {};
    if (req.body?.menu_id !== undefined) {
      if (typeof req.body.menu_id !== "string" || !req.body.menu_id.trim())
        throw httpError(400, "VALIDATION_ERROR", "Menu tidak valid");
      patch.menu_id = req.body.menu_id.trim();
    }
    if (req.body?.qty !== undefined) {
      if (
        !Number.isInteger(req.body.qty) ||
        req.body.qty < 1 ||
        req.body.qty > 100
      )
        throw httpError(
          400,
          "VALIDATION_ERROR",
          "Jumlah harus bilangan bulat 1 sampai 100",
        );
      patch.qty = req.body.qty;
    }
    if (req.body?.payment_method !== undefined) {
      if (!PAYMENTS.includes(req.body.payment_method))
        throw httpError(
          400,
          "VALIDATION_ERROR",
          "Metode pembayaran tidak valid",
        );
      patch.payment_method = req.body.payment_method;
    }
    await withTransaction(async (q) => {
      const shift = await findActiveShift(q, req.staff.cart_id, { lock: true });
      const tx = await loadEditable(
        q,
        req.params.id,
        req.staff.cart_id,
        wibParts(now()),
      );
      const { next, changed } = planEdit(tx, patch, await loadMenu(q));
      if (!changed)
        throw httpError(400, "VALIDATION_ERROR", "Tidak ada yang diubah");
      const open = await q(
        `SELECT request_id FROM transaction_void_requests WHERE transaction_id = $1 AND status = 'pending'`,
        [tx.transaction_id],
      );
      if (open.rows.length)
        throw httpError(
          409,
          "ALREADY_REQUESTED",
          "Sudah diajukan, menunggu admin.",
        );
      // Cek awal agar staf langsung tahu bila usulan melebihi stok (dicek ulang saat admin menyetujui).
      if (shift) {
        const sold = await shiftTransactions(q, shift.shift_id);
        assertStock(
          shift,
          sold,
          sold.map((r) => (r.transaction_id === tx.transaction_id ? next : r)),
        );
      }
      const rp = (n) => `Rp${n.toLocaleString("id-ID")}`;
      await q(
        `INSERT INTO transaction_void_requests
           (transaction_id, shift_id, cart_id, detail, reason, requested_by, request_type, new_data)
         VALUES ($1,$2,$3,$4,$5,$6,'edit',$7)`,
        [
          tx.transaction_id,
          tx.shift_id,
          req.staff.cart_id,
          `Ubah: ${tx.qty}× ${tx.menu_name}, ${rp(tx.total_price)}, ${tx.payment_method} → ${next.qty}× ${next.menu_name}, ${rp(next.total_price)}, ${next.payment_method}`,
          reason,
          req.staff.user_id,
          JSON.stringify({
            menu_id: next.menu_id,
            qty: next.qty,
            payment_method: next.payment_method,
          }),
        ],
      );
    });
    res.status(201).json({ status: "pending" });
  } catch (e) {
    next(e);
  }
});

export default router;
