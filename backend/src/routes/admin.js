import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../db/pool.js";
import {
  resolvePeriod,
  parse,
  badRequest,
  isoDate,
  TODAY_WIB,
} from "../lib/filters.js";
import { driveImageUrl } from "./menu.js";
import { queueSpreadsheetSync } from "../lib/spreadsheetSync.js";
import { stockOf, planEdit, assertStock } from "../lib/staffRules.js";
import { shiftTransactions } from "../lib/shiftQueries.js";
import { httpError } from "../lib/httpError.js";
import { publish } from "../lib/cartHub.js";
import {
  isSpreadsheetSyncConfigured,
  spreadsheetLink,
} from "../lib/spreadsheetSync.js";

// Operasional admin (semua khusus role admin; middleware dipasang di routes/index.js).
//   GET   /admin/fleet?date=YYYY-MM-DD          status armada + performa hari itu (default: hari ini WIB)
//   PATCH /admin/carts/:cart_id/authorization   izin gerobak tampil di peta publik (carts.is_authorized)
//   POST  /admin/carts                          tambah gerobak baru (cart_id dibuat otomatis: CRT-05, ...)
//   PATCH /admin/carts/:cart_id                 ubah nama / mode / lokasi basis / kapasitas / nama penjaga
//   DELETE /admin/carts/:cart_id                hapus gerobak (ditolak bila masih ada staf atau punya riwayat penjualan)
//   GET   /admin/transactions                   log transaksi (filter + paginasi)
//   GET   /admin/transactions/recent            transaksi terbaru
//   GET   /admin/transactions/export            CSV sesuai filter
//   GET   /admin/spreadsheet                    tautan utama + status sinkronisasi
//   GET   /admin/transactions/audit             riwayat ubah/hapus transaksi oleh staf
//   GET   /admin/transactions/compare           perbandingan cepat bulan terpilih vs bulan sebelumnya
//   GET   /admin/menu                           katalog + performa penjualan
//   POST  /admin/menu                           tambah menu baru (menu_id dibuat otomatis)
//   PATCH /admin/menu/:menu_id                  ubah detail / harga / ketersediaan
//   DELETE /admin/menu/:menu_id                 hapus menu yang belum punya riwayat transaksi
const router = Router();

/* ───────────────────────────── ARMADA ───────────────────────────── */

// Pengajuan pembatalan transaksi dari staf.
router.get("/void-requests", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM transaction_void_requests WHERE status = 'pending' ORDER BY request_id`,
    );
    res.json({
      rows: rows.map((r) => ({
        request_id: r.request_id,
        transaction_id: r.transaction_id,
        cart_id: r.cart_id,
        detail: r.detail,
        reason: r.reason,
        request_type: r.request_type ?? "void", // "void" | "edit"
      })),
    });
  } catch (e) {
    if (e.code === "42P01") return res.json({ rows: [] }); // tabel belum dimigrasi
    next(e);
  }
});

router.post("/void-requests/:id", async (req, res, next) => {
  try {
    const approve = req.body?.approve === true;
    await withTransaction(async (q) => {
      const found = await q(
        `SELECT * FROM transaction_void_requests WHERE request_id = $1 AND status = 'pending' FOR UPDATE`,
        [Number(req.params.id) || 0],
      );
      const r = found.rows[0];
      if (!r)
        throw httpError(
          404,
          "NOT_FOUND",
          "Pengajuan tidak ditemukan atau sudah diputuskan",
        );
      await q(
        `UPDATE transaction_void_requests SET status = $2, decided_by = $3, decided_at = NOW() WHERE request_id = $1`,
        [
          r.request_id,
          approve ? "approved" : "rejected",
          req.user?.user_id ?? null,
        ],
      );
      if (!approve) return;
      const shift = (
        await q(`SELECT * FROM shifts WHERE shift_id = $1 FOR UPDATE`, [
          r.shift_id,
        ])
      ).rows[0];
      const tx = (
        await q(
          `SELECT * FROM transactions WHERE transaction_id = $1 AND shift_id = $2`,
          [r.transaction_id, r.shift_id],
        )
      ).rows[0];
      if (!tx) return;
      if ((r.request_type ?? "void") === "edit") {
        // Perubahan: hitung ulang dari data menu saat ini, cek stok, ubah baris, catat audit 'update'.
        const menuRows = (
          await q(
            `SELECT menu_id, menu_name, category, unit_type, price, hpp_asumsi, is_available FROM menu`,
          )
        ).rows;
        const proposal =
          typeof r.new_data === "string" ? JSON.parse(r.new_data) : r.new_data;
        const { next, changed } = planEdit(
          tx,
          proposal ?? {},
          Object.fromEntries(menuRows.map((m) => [m.menu_id, m])),
        );
        if (changed) {
          const sold = await shiftTransactions(q, r.shift_id);
          assertStock(
            shift,
            sold,
            sold.map((x) =>
              x.transaction_id === tx.transaction_id ? next : x,
            ),
          );
          await q(
            `UPDATE transactions SET menu_id=$2, menu_name=$3, category=$4, unit_type=$5, qty=$6,
                    unit_price=$7, total_price=$8, hpp_asumsi_total=$9, payment_method=$10, order_type=$11
              WHERE transaction_id=$1`,
            [
              tx.transaction_id,
              next.menu_id,
              next.menu_name,
              next.category,
              next.unit_type,
              next.qty,
              next.unit_price,
              next.total_price,
              next.hpp_asumsi_total,
              next.payment_method,
              next.order_type,
            ],
          );
          const after = (
            await q(`SELECT * FROM transactions WHERE transaction_id = $1`, [
              tx.transaction_id,
            ])
          ).rows[0];
          await q(
            `INSERT INTO transaction_audit_log (transaction_id, shift_id, action, actor_user_id, before_data, after_data)
             VALUES ($1,$2,'update',$3,$4,$5)`,
            [
              tx.transaction_id,
              tx.shift_id,
              req.user?.user_id ?? null,
              JSON.stringify(tx),
              JSON.stringify(after),
            ],
          );
          await queueSpreadsheetSync(q, tx.transaction_id);
          if (shift.cup_sisa !== null) {
            const stok = stockOf(shift, await shiftTransactions(q, r.shift_id));
            await q(
              `UPDATE shifts SET cup_sisa = $2, botol_sisa = $3 WHERE shift_id = $1`,
              [r.shift_id, stok.cup_sisa, stok.botol_sisa],
            );
          }
        }
        return;
      }
      await q(`DELETE FROM transactions WHERE transaction_id = $1`, [
        tx.transaction_id,
      ]);
      await q(
        `INSERT INTO transaction_audit_log (transaction_id, shift_id, action, actor_user_id, before_data, after_data)
         VALUES ($1,$2,'delete',$3,$4,NULL)`,
        [
          tx.transaction_id,
          tx.shift_id,
          req.user?.user_id ?? null,
          JSON.stringify(tx),
        ],
      );
      await queueSpreadsheetSync(q, tx.transaction_id);
      // shift yang sudah ditutup staf: sisa stok dihitung ulang
      if (shift.cup_sisa !== null) {
        const stok = stockOf(shift, await shiftTransactions(q, r.shift_id));
        await q(
          `UPDATE shifts SET cup_sisa = $2, botol_sisa = $3 WHERE shift_id = $1`,
          [r.shift_id, stok.cup_sisa, stok.botol_sisa],
        );
      }
    });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.get("/fleet", async (req, res, next) => {
  try {
    const { date } = parse(
      z.object({
        date: isoDate.optional(),
      }),
      req.query,
    );
    const today = (
      await query(`SELECT to_char(${TODAY_WIB},'YYYY-MM-DD') AS d`)
    ).rows[0].d;
    const target = date ?? today;
    const latest = (
      await query(
        `SELECT to_char(MAX(transaction_timestamp)::date,'YYYY-MM-DD') AS d FROM transactions`,
      )
    ).rows[0].d;

    const { rows } = await query(
      `WITH day_tx AS (
         SELECT t.cart_id, COUNT(*)::int AS tx, SUM(t.total_price)::float8 AS rev,
                COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='cup'),0)::int AS cups,
                COALESCE(SUM(t.qty) FILTER (WHERE t.unit_type='botol'),0)::int AS bottles
           FROM transactions t
          WHERE t.transaction_timestamp >= $1::date AND t.transaction_timestamp < ($1::date + 1)
          GROUP BY t.cart_id
       ), day_sh AS (
         SELECT s.cart_id, COUNT(*)::int AS shifts,
                MIN(s.start_time) AS first_start, MAX(COALESCE(s.end_time, s.start_time)) AS last_end,
                COUNT(*) FILTER (WHERE s.status='aktif')::int AS open_shifts,
                SUM(s.cup_dibawa)::int AS cup_dibawa
           FROM shifts s WHERE s.shift_date = $1::date GROUP BY s.cart_id
       ), open_sh AS (
         SELECT DISTINCT ON (s.cart_id) s.cart_id, s.shift_id, to_char(s.start_time,'YYYY-MM-DD"T"HH24:MI:SS') AS started_at,
                s.cup_dibawa, s.location_id
           FROM shifts s WHERE s.status='aktif' AND s.shift_date = $2::date ORDER BY s.cart_id, s.start_time DESC
       ), stale_sh AS (
         SELECT DISTINCT cart_id FROM shifts WHERE status='aktif' AND shift_date < $2::date
       ), last_sh AS (
         SELECT DISTINCT ON (s.cart_id) s.cart_id, to_char(s.shift_date,'YYYY-MM-DD') AS d, s.location_id
           FROM shifts s ORDER BY s.cart_id, s.shift_date DESC, s.start_time DESC
       ), agg AS (
         SELECT cart_id, to_char(MAX(transaction_timestamp),'YYYY-MM-DD"T"HH24:MI:SS') AS last_tx FROM transactions GROUP BY cart_id
       )
       SELECT c.cart_id, c.cart_name, c.unit_type, c.default_mode, c.staff_alias, c.cup_capacity,
              c.is_authorized, c.is_active, c.home_location_id,
              c.current_latitude::float8 AS current_latitude, c.current_longitude::float8 AS current_longitude,
              to_char(c.last_updated_at AT TIME ZONE 'Asia/Jakarta','YYYY-MM-DD"T"HH24:MI:SS') AS last_updated_at,
              hl.location_name AS home_location_name, hl.area AS home_area,
              cl.location_name AS current_location_name, cl.area AS current_area,
              cl.latitude::float8 AS current_location_latitude,
              cl.longitude::float8 AS current_location_longitude,
              ol.location_name AS open_location_name, ol.area AS open_area,
              ll.location_name AS last_location_name,
              COALESCE(dt.tx,0) AS tx_today, COALESCE(dt.rev,0) AS revenue_today_idr,
              COALESCE(dt.cups,0) AS cups_sold_today, COALESCE(dt.bottles,0) AS bottles_sold_today,
              COALESCE(ds.shifts,0) AS shifts_today, COALESCE(ds.open_shifts,0) AS open_shifts_today,
              to_char(ds.first_start,'HH24:MI') AS first_start, to_char(ds.last_end,'HH24:MI') AS last_end,
              os.shift_id AS open_shift_id, os.started_at AS open_shift_started_at, os.cup_dibawa AS open_cup_dibawa,
              ls.d AS last_shift_date, ag.last_tx AS last_tx_at, st.cart_id AS stale_cart_id
         FROM carts c
         LEFT JOIN locations hl ON hl.location_id = c.home_location_id
         LEFT JOIN locations cl ON cl.location_id = c.current_location_id
         LEFT JOIN day_tx dt ON dt.cart_id = c.cart_id
         LEFT JOIN day_sh ds ON ds.cart_id = c.cart_id
         LEFT JOIN open_sh os ON os.cart_id = c.cart_id
         LEFT JOIN locations ol ON ol.location_id = os.location_id
         LEFT JOIN last_sh ls ON ls.cart_id = c.cart_id
         LEFT JOIN locations ll ON ll.location_id = ls.location_id
         LEFT JOIN agg ag ON ag.cart_id = c.cart_id
         LEFT JOIN stale_sh st ON st.cart_id = c.cart_id
        ORDER BY c.cart_id`,
      [target, today],
    );
    const staff = await query(
      `SELECT user_id, full_name, username, assigned_cart_id, is_account_active
         FROM users WHERE role='staff' AND is_account_active = TRUE ORDER BY user_id`,
    );
    const byCart = {};
    for (const s of staff.rows) (byCart[s.assigned_cart_id] ??= []).push(s);

    const carts = rows.map((c) => {
      // Shift hari lalu yang lupa ditutup tidak boleh membuat gerobak terlihat masih berjualan.
      const stale = Boolean(c.stale_cart_id) && !c.open_shift_id;
      const live = Boolean(c.open_shift_id) || (Boolean(c.is_active) && !stale);
      const status = !c.is_authorized ? "diblokir" : live ? "aktif" : "offline";
      const shiftLabel = c.open_shift_started_at
        ? `Sejak ${c.open_shift_started_at.slice(11, 16)}`
        : c.first_start
          ? `${c.first_start}–${c.last_end}`
          : null;
      return {
        cart_id: c.cart_id,
        cart_name: c.cart_name,
        unit_type: c.unit_type,
        default_mode: c.default_mode,
        staff_alias: c.staff_alias,
        staff: (byCart[c.cart_id] ?? []).map((s) => ({
          user_id: s.user_id,
          full_name: s.full_name,
          username: s.username,
        })),
        staff_id: byCart[c.cart_id]?.[0]?.user_id ?? null,
        status,
        is_authorized: c.is_authorized,
        is_active: Boolean(c.is_active) && !stale,
        gps_allowed: c.is_authorized,
        shift_label: shiftLabel,
        location_name:
          c.current_location_name ??
          c.open_location_name ??
          c.last_location_name ??
          c.home_location_name,
        location_live: Boolean(c.current_location_name ?? c.open_location_name),
        area: c.current_area ?? c.open_area ?? c.home_area,
        home_location_id: c.home_location_id,
        home_location_name: c.home_location_name,
        current_location_latitude: c.current_location_latitude,
        current_location_longitude: c.current_location_longitude,
        current_latitude: stale ? null : c.current_latitude,
        current_longitude: stale ? null : c.current_longitude,
        last_updated_at: c.last_updated_at,
        cup_capacity: c.cup_capacity,
        cups_sold_today: c.cups_sold_today,
        bottles_sold_today: c.bottles_sold_today,
        revenue_today_idr: c.revenue_today_idr,
        transactions_today: c.tx_today,
        shifts_today: c.shifts_today,
        open_shift: c.open_shift_id
          ? {
              shift_id: c.open_shift_id,
              started_at: c.open_shift_started_at,
              cup_dibawa: c.open_cup_dibawa,
            }
          : null,
        last_shift_date: c.last_shift_date,
        last_transaction_at: c.last_tx_at,
      };
    });
    res.json({
      date: target,
      is_today: target === today,
      today,
      latest_data_date: latest,
      carts,
      totals: {
        carts: carts.length,
        active: carts.filter((c) => c.status === "aktif").length,
        blocked: carts.filter((c) => c.status === "diblokir").length,
        cups: carts.reduce((a, c) => a + c.cups_sold_today, 0),
        revenue: carts.reduce((a, c) => a + c.revenue_today_idr, 0),
        transactions: carts.reduce((a, c) => a + c.transactions_today, 0),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.patch("/carts/:cart_id/authorization", async (req, res, next) => {
  try {
    const { allowed } = parse(
      z.object({
        allowed: z.boolean({ message: "Field 'allowed' harus true/false" }),
      }),
      req.body,
    );
    const { rows } = await query(
      `UPDATE carts SET is_authorized = $2
        WHERE cart_id = $1 RETURNING cart_id, is_authorized, is_active`,
      [req.params.cart_id, allowed],
    );
    if (!rows[0])
      return res
        .status(404)
        .json({ error: "NOT_FOUND", message: "Gerobak tidak ditemukan" });
    publish(); // peta customer ikut berubah seketika (SSE)
    res.json({ cart: rows[0] });
  } catch (e) {
    next(e);
  }
});

/* ─────────────────────── KELOLA GEROBAK (tambah / ubah / hapus) ─────────────────────── */

const CART_MODES = ["tetap", "mangkal", "keliling"];
const cartShape = {
  cart_name: z
    .string()
    .trim()
    .min(1, "Nama gerobak wajib diisi")
    .max(50, "Nama gerobak maksimal 50 karakter"),
  default_mode: z.enum(CART_MODES, { message: "Mode operasi tidak valid" }),
  staff_alias: z.string().trim().max(30, "Nama penjaga maksimal 30 karakter"),
  home_location_id: z
    .string()
    .trim()
    .min(1, "Pilih lokasi basis gerobak")
    .max(10, "Lokasi basis tidak valid"),
  cup_capacity: z.coerce
    .number({ message: "Kapasitas harus berupa angka" })
    .int("Kapasitas harus bilangan bulat")
    .min(1, "Kapasitas minimal 1 cup")
    .max(1000, "Kapasitas maksimal 1.000 cup"),
};
const createCartSchema = z.object({
  ...cartShape,
  staff_alias: cartShape.staff_alias.optional(),
});
const patchCartSchema = z
  .object(cartShape)
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Tidak ada perubahan yang dikirim");

// Outlet tetap hanya untuk mode "tetap"; selain itu dianggap gerobak keliling/mangkal.
const unitTypeOf = (mode) =>
  mode === "tetap" ? "outlet_tetap" : "gerobak_keliling";

const CART_SELECT = `
  SELECT c.cart_id, c.cart_name, c.unit_type, c.default_mode, c.staff_alias, c.home_location_id,
         c.cup_capacity, c.is_authorized, c.is_active,
         l.location_name AS home_location_name, l.area AS home_area
    FROM carts c LEFT JOIN locations l ON l.location_id = c.home_location_id`;

async function assertLocation(id) {
  const { rows } = await query(
    "SELECT 1 FROM locations WHERE location_id = $1",
    [id],
  );
  if (!rows[0]) throw badRequest("Lokasi basis yang dipilih tidak ditemukan");
}
async function assertCartNameFree(name, exceptId = null) {
  const { rows } = await query(
    "SELECT cart_id FROM carts WHERE LOWER(cart_name) = LOWER($1) AND cart_id <> $2",
    [name, exceptId ?? ""],
  );
  if (rows[0])
    throw httpError(
      409,
      "CONFLICT",
      "Nama gerobak sudah dipakai. Gunakan nama lain.",
    );
}
// ID berformat tetap CRT-00, CRT-01, ... (lanjut dari nomor terbesar yang ada)
async function nextCartId() {
  const { rows } = await query(
    "SELECT cart_id FROM carts WHERE cart_id LIKE 'CRT-%'",
  );
  const max = rows.reduce(
    (m, r) => Math.max(m, parseInt(r.cart_id.slice(4), 10) || 0),
    -1,
  );
  return `CRT-${String(max + 1).padStart(2, "0")}`;
}

router.post("/carts", async (req, res, next) => {
  try {
    const b = parse(createCartSchema, req.body);
    await assertLocation(b.home_location_id);
    await assertCartNameFree(b.cart_name);
    let cartId = null;
    for (let attempt = 0; attempt < 5 && !cartId; attempt++) {
      const candidate = await nextCartId();
      try {
        await query(
          `INSERT INTO carts (cart_id, cart_name, unit_type, default_mode, staff_alias,
                              home_location_id, cup_capacity, source_status, is_authorized, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'input_admin',TRUE,FALSE)`,
          [
            candidate,
            b.cart_name,
            unitTypeOf(b.default_mode),
            b.default_mode,
            b.staff_alias || "Belum ditentukan",
            b.home_location_id,
            b.cup_capacity,
          ],
        );
        cartId = candidate;
      } catch (e) {
        if (e.code !== "23505") throw e; // nomor ID dipakai admin lain barusan: coba nomor berikutnya
      }
    }
    if (!cartId) throw new Error("Gagal membuat ID gerobak, coba lagi");
    const { rows } = await query(`${CART_SELECT} WHERE c.cart_id = $1`, [
      cartId,
    ]);
    publish();
    res.status(201).json({ cart: rows[0] });
  } catch (e) {
    next(e);
  }
});

router.patch("/carts/:cart_id", async (req, res, next) => {
  try {
    const b = parse(patchCartSchema, req.body);
    const id = req.params.cart_id;
    const found = await query("SELECT 1 FROM carts WHERE cart_id = $1", [id]);
    if (!found.rows[0])
      throw httpError(404, "NOT_FOUND", "Gerobak tidak ditemukan");
    if (b.home_location_id) await assertLocation(b.home_location_id);
    if (b.cart_name) await assertCartNameFree(b.cart_name, id);

    const sets = [];
    const params = [id];
    const add = (col, v) => {
      params.push(v);
      sets.push(`${col} = $${params.length}`);
    };
    if (b.cart_name !== undefined) add("cart_name", b.cart_name);
    if (b.default_mode !== undefined) {
      add("default_mode", b.default_mode);
      add("unit_type", unitTypeOf(b.default_mode));
    }
    if (b.staff_alias !== undefined)
      add("staff_alias", b.staff_alias || "Belum ditentukan");
    if (b.home_location_id !== undefined)
      add("home_location_id", b.home_location_id);
    if (b.cup_capacity !== undefined) add("cup_capacity", b.cup_capacity);
    await query(
      `UPDATE carts SET ${sets.join(", ")} WHERE cart_id = $1`,
      params,
    );
    const { rows } = await query(`${CART_SELECT} WHERE c.cart_id = $1`, [id]);
    publish();
    res.json({ cart: rows[0] });
  } catch (e) {
    next(e);
  }
});

router.delete("/carts/:cart_id", async (req, res, next) => {
  try {
    const id = req.params.cart_id;
    const found = await query(
      "SELECT cart_name FROM carts WHERE cart_id = $1",
      [id],
    );
    if (!found.rows[0])
      throw httpError(404, "NOT_FOUND", "Gerobak tidak ditemukan");

    const staff = await query(
      `SELECT full_name FROM users
        WHERE assigned_cart_id = $1 AND role = 'staff' AND is_account_active = TRUE
        ORDER BY full_name`,
      [id],
    );
    if (staff.rows.length)
      throw httpError(
        409,
        "CONFLICT",
        `Gerobak masih dipegang ${staff.rows.map((s) => s.full_name).join(", ")}. Pindahkan staf ke gerobak lain lewat Akun staf dulu.`,
      );

    // Gerobak yang pernah berjualan tidak dihapus agar riwayat & rekonsiliasi tetap utuh.
    const used = await query(
      `SELECT 1 FROM shifts WHERE cart_id = $1
       UNION ALL SELECT 1 FROM transactions WHERE cart_id = $1 LIMIT 1`,
      [id],
    );
    if (used.rows[0])
      throw httpError(
        409,
        "CONFLICT",
        "Gerobak ini punya riwayat penjualan sehingga tidak bisa dihapus. Cabut izin tampilnya agar disembunyikan dari peta.",
      );

    try {
      await query("DELETE FROM carts WHERE cart_id = $1", [id]);
    } catch (e) {
      if (e.code === "23503")
        throw httpError(
          409,
          "CONFLICT",
          "Gerobak masih dipakai data lain sehingga tidak bisa dihapus.",
        );
      throw e;
    }
    publish();
    res.json({
      cart_id: id,
      message: `${found.rows[0].cart_name} dihapus dari armada.`,
    });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────────── TRANSAKSI ───────────────────────────── */

const txFilter = z.object({
  start_date: isoDate.optional(),
  end_date: isoDate.optional(),
  cart_id: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,10}$/)
    .optional(),
  payment_method: z.enum(["Tunai", "QRIS", "Tidak Diketahui"]).optional(),
  category: z.enum(["Kopi", "Non Kopi", "Botolan"]).optional(),
  order_type: z.enum(["reguler", "bulk_order"]).optional(),
  menu_id: z.string().trim().max(10).optional(),
  q: z.string().trim().max(60).optional(),
});
const txPaging = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  sort: z.enum(["newest", "oldest", "total_desc"]).default("newest"),
});

function txWhere(raw) {
  const f = parse(txFilter, raw);
  if (f.start_date && f.end_date && f.start_date > f.end_date)
    throw badRequest("Tanggal mulai tidak boleh setelah tanggal akhir");
  const p = [];
  const w = [];
  const add = (sql, v) => {
    p.push(v);
    w.push(sql.replace("?", `$${p.length}`));
  };
  if (f.start_date) add("t.transaction_timestamp >= ?::date", f.start_date);
  if (f.end_date) add("t.transaction_timestamp < (?::date + 1)", f.end_date);
  if (f.cart_id && f.cart_id.toUpperCase() !== "ALL")
    add("t.cart_id = ?", f.cart_id);
  if (f.payment_method) add("t.payment_method = ?", f.payment_method);
  if (f.category) add("t.category = ?", f.category);
  if (f.order_type) add("t.order_type = ?", f.order_type);
  if (f.menu_id) add("t.menu_id = ?", f.menu_id);
  if (f.q) {
    p.push(`%${f.q.replace(/[%_\\]/g, "\\$&")}%`);
    const i = p.length;
    w.push(
      `(t.transaction_id ILIKE $${i} OR t.menu_name ILIKE $${i} OR t.shift_id ILIKE $${i})`,
    );
  }
  const where = w.length ? `WHERE ${w.join(" AND ")}` : "";
  return { where, p };
}

const TX_COLS = `t.transaction_id, t.shift_id, to_char(t.transaction_timestamp,'YYYY-MM-DD"T"HH24:MI:SS') AS timestamp,
  t.cart_id, c.cart_name, c.staff_alias, l.location_name, t.menu_id, t.menu_name, t.category, t.unit_type,
  t.qty, t.unit_price, t.total_price, t.hpp_asumsi_total, t.payment_method, t.order_type, u.full_name AS staff_name`;
const TX_FROM = `FROM transactions t JOIN carts c ON c.cart_id = t.cart_id JOIN locations l ON l.location_id = t.location_id
  LEFT JOIN users u ON u.user_id = t.staff_user_id`;
const TX_ORDER = {
  newest: "t.transaction_timestamp DESC, t.transaction_id DESC",
  oldest: "t.transaction_timestamp ASC, t.transaction_id ASC",
  total_desc: "t.total_price DESC, t.transaction_timestamp DESC",
};

router.get("/transactions/recent", async (req, res, next) => {
  try {
    const { limit } = parse(
      z.object({ limit: z.coerce.number().int().min(1).max(50).default(8) }),
      req.query,
    );
    const [rows, today] = await Promise.all([
      query(
        `SELECT ${TX_COLS} ${TX_FROM} ORDER BY t.transaction_timestamp DESC, t.transaction_id DESC LIMIT $1`,
        [limit],
      ),
      query(
        `SELECT COUNT(*)::int AS n, COALESCE(SUM(total_price),0)::float8 AS rev FROM transactions
          WHERE transaction_timestamp >= ${TODAY_WIB} AND transaction_timestamp < (${TODAY_WIB} + 1)`,
      ),
    ]);
    const total = await query(`SELECT COUNT(*)::int AS n FROM transactions`);
    res.json({
      total_today: today.rows[0].n,
      revenue_today_idr: today.rows[0].rev,
      total_all: total.rows[0].n,
      rows: rows.rows.map((r) => ({
        transaction_id: r.transaction_id,
        date: r.timestamp.slice(0, 10),
        time: r.timestamp.slice(11, 16),
        cart_id: r.cart_id,
        staff_alias: r.staff_name ?? r.staff_alias,
        items: `${r.qty} ${r.unit_type} · ${r.menu_name}`,
        payment_method: r.payment_method,
        total_idr: r.total_price,
        status:
          r.payment_method === "Tidak Diketahui" ? "perlu_dicek" : "tersimpan",
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.get("/spreadsheet", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT COUNT(*) FILTER (WHERE version > synced_version)::int AS pending_count,
              COUNT(*) FILTER (
                WHERE version > synced_version AND last_error IS NOT NULL
              )::int AS failed_count,
              MAX(last_synced_at) AS last_synced_at,
              (
                SELECT last_error
                  FROM transaction_spreadsheet_sync
                 WHERE version > synced_version AND last_error IS NOT NULL
                 ORDER BY updated_at DESC
                 LIMIT 1
              ) AS last_error
         FROM transaction_spreadsheet_sync`,
    );
    res.json({
      url: spreadsheetLink(),
      sync_enabled: isSpreadsheetSyncConfigured(),
      ...rows[0],
    });
  } catch (e) {
    next(e);
  }
});

/* Perbandingan cepat bulan ini vs bulan lalu. "Bulan ini" = bulan terbaru yang punya data
   (data simulasi berhenti di Okt 2026), bisa diganti lewat ?month=YYYY-MM. */
const monthParam = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Format bulan harus YYYY-MM")
    .optional(),
});
const shiftMonth = (ym, n) => {
  const d = new Date(
    Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1),
  );
  return d.toISOString().slice(0, 7);
};
const daysInMonth = (ym) =>
  new Date(
    Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0),
  ).getUTCDate();

async function monthStats(ym) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS transactions, COALESCE(SUM(total_price),0)::float8 AS revenue_idr,
            COALESCE(SUM(total_price - hpp_asumsi_total),0)::float8 AS profit_idr,
            COALESCE(SUM(qty),0)::int AS qty,
            COUNT(DISTINCT transaction_timestamp::date)::int AS active_days,
            to_char(MAX(transaction_timestamp),'YYYY-MM-DD') AS last_date
       FROM transactions
      WHERE transaction_timestamp >= $1::date AND transaction_timestamp < $2::date`,
    [`${ym}-01`, `${shiftMonth(ym, 1)}-01`],
  );
  const r = rows[0];
  return {
    month: ym,
    days_in_month: daysInMonth(ym),
    transactions: r.transactions,
    revenue_idr: r.revenue_idr,
    profit_idr: r.profit_idr,
    qty: r.qty,
    active_days: r.active_days,
    last_date: r.last_date,
    avg_per_tx_idr: r.transactions ? r.revenue_idr / r.transactions : 0,
    avg_revenue_per_day_idr: r.active_days ? r.revenue_idr / r.active_days : 0,
    has_data: r.transactions > 0,
  };
}

router.get("/transactions/compare", async (req, res, next) => {
  try {
    const { month } = parse(monthParam, req.query);
    const list = await query(
      `SELECT DISTINCT to_char(transaction_timestamp,'YYYY-MM') AS m FROM transactions ORDER BY m DESC`,
    );
    const months = list.rows.map((r) => r.m);
    const current = month ?? months[0];
    if (!current)
      return res.json({ months, month: null, current: null, previous: null });
    // Pembanding = bulan kalender sebelumnya; bila bulan itu kosong (mis. data simulasi berhenti Okt,
    // lalu kasir mulai mencatat Des), pakai bulan terdekat sebelumnya yang punya data.
    const adjacent = shiftMonth(current, -1);
    const prevMonth = months.includes(adjacent)
      ? adjacent
      : (months.find((m) => m < current) ?? adjacent);
    const [cur, prev] = await Promise.all([
      monthStats(current),
      monthStats(prevMonth),
    ]);
    res.json({
      months,
      month: current,
      current: cur,
      previous: prev,
      prev_is_adjacent: prevMonth === adjacent,
    });
  } catch (e) {
    next(e);
  }
});

/* Riwayat ubah/hapus transaksi oleh staf (tabel transaction_audit_log dari migrasi 001).
   Bila migrasi belum dijalankan, endpoint tetap menjawab dengan available:false. */
async function auditReady() {
  try {
    const { rows } = await query(
      `SELECT to_regclass('transaction_audit_log') IS NOT NULL AS ok`,
    );
    return Boolean(rows[0]?.ok);
  } catch {
    return false;
  }
}

router.get("/transactions/audit", async (req, res, next) => {
  try {
    const { limit } = parse(
      z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) }),
      req.query,
    );
    if (!(await auditReady())) return res.json({ available: false, rows: [] });
    const { rows } = await query(
      `SELECT a.audit_id, a.transaction_id, a.shift_id, a.action, a.before_data, a.after_data,
              to_char(a.created_at AT TIME ZONE 'Asia/Jakarta','YYYY-MM-DD"T"HH24:MI:SS') AS at,
              u.full_name AS actor_name, s.cart_id
         FROM transaction_audit_log a
         LEFT JOIN users u ON u.user_id = a.actor_user_id
         LEFT JOIN shifts s ON s.shift_id = a.shift_id
        ORDER BY a.created_at DESC, a.audit_id DESC
        LIMIT $1`,
      [limit],
    );
    res.json({
      available: true,
      rows: rows.map((r) => ({
        audit_id: r.audit_id,
        transaction_id: r.transaction_id,
        action: r.action,
        at: r.at,
        actor_name: r.actor_name,
        cart_id: r.cart_id,
        before: r.before_data,
        after: r.after_data,
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.get("/transactions", async (req, res, next) => {
  try {
    const { page, limit, sort } = parse(txPaging, req.query);
    const { where, p } = txWhere(req.query);
    const [list, agg] = await Promise.all([
      query(
        `SELECT ${TX_COLS} ${TX_FROM} ${where} ORDER BY ${TX_ORDER[sort]} LIMIT $${p.length + 1} OFFSET $${p.length + 2}`,
        [...p, limit, (page - 1) * limit],
      ),
      query(
        `SELECT COUNT(*)::int AS total, COALESCE(SUM(t.total_price),0)::float8 AS revenue,
                COALESCE(SUM(t.total_price - t.hpp_asumsi_total),0)::float8 AS profit, COALESCE(SUM(t.qty),0)::int AS qty
           FROM transactions t ${where}`,
        p,
      ),
    ]);
    const a = agg.rows[0];
    // Tandai baris yang pernah diubah staf (hanya bila tabel audit sudah ada)
    const edited = new Set();
    if (list.rows.length && (await auditReady())) {
      const hit = await query(
        `SELECT DISTINCT transaction_id FROM transaction_audit_log
          WHERE action = 'update' AND transaction_id = ANY($1::text[])`,
        [list.rows.map((r) => r.transaction_id)],
      );
      for (const h of hit.rows) edited.add(h.transaction_id);
    }
    res.json({
      rows: list.rows.map((r) => ({
        ...r,
        staff: r.staff_name ?? r.staff_alias,
        edited: edited.has(r.transaction_id),
      })),
      summary: {
        total: a.total,
        revenue_idr: a.revenue,
        profit_idr: a.profit,
        qty: a.qty,
      },
      pagination: {
        page,
        limit,
        total: a.total,
        pages: Math.max(1, Math.ceil(a.total / limit)),
      },
    });
  } catch (e) {
    next(e);
  }
});

const csvCell = (v) => {
  let s = String(v ?? "");
  // cegah injeksi rumus saat dibuka di Excel/Sheets
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
router.get("/transactions/export", async (req, res, next) => {
  try {
    const { sort } = parse(txPaging, req.query);
    const { where, p } = txWhere(req.query);
    const { rows } = await query(
      `SELECT ${TX_COLS} ${TX_FROM} ${where} ORDER BY ${TX_ORDER[sort]} LIMIT 50000`,
      p,
    );
    const head = [
      "ID Transaksi",
      "Shift",
      "Waktu",
      "Gerobak",
      "Lokasi",
      "Staf",
      "Menu",
      "Kategori",
      "Satuan",
      "Qty",
      "Harga satuan",
      "Total",
      "HPP",
      "Pembayaran",
      "Tipe pesanan",
    ];
    const lines = rows.map((r) =>
      [
        r.transaction_id,
        r.shift_id,
        r.timestamp.replace("T", " "),
        r.cart_name,
        r.location_name,
        r.staff_name ?? r.staff_alias,
        r.menu_name,
        r.category,
        r.unit_type,
        r.qty,
        r.unit_price,
        r.total_price,
        r.hpp_asumsi_total,
        r.payment_method,
        r.order_type,
      ]
        .map(csvCell)
        .join(","),
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="transaksi-kopi-sewu.csv"',
    );
    res.send("﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n"));
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────────── MENU ───────────────────────────── */

router.get("/menu", async (req, res, next) => {
  try {
    const f = await resolvePeriod(req.query);
    const { rows } = await query(
      `SELECT m.menu_id, m.menu_name, m.category, m.unit_type, m.price, m.hpp_asumsi, m.estimated_margin, m.is_available,
              m.image_gdrive_url, m.price_source, m.hpp_source,
              COALESCE(SUM(t.qty),0)::int AS qty_sold, COALESCE(SUM(t.total_price),0)::float8 AS revenue_idr,
              COALESCE(SUM(t.total_price - t.hpp_asumsi_total),0)::float8 AS profit_idr
         FROM menu m
         LEFT JOIN transactions t ON t.menu_id = m.menu_id
              AND t.transaction_timestamp >= $1::date AND t.transaction_timestamp < ($2::date + 1)
        GROUP BY m.menu_id ORDER BY m.menu_id`,
      [f.start, f.end],
    );
    const totalRev = rows.reduce((a, r) => a + r.revenue_idr, 0);
    res.json({
      period: { start_date: f.start, end_date: f.end },
      menu: rows.map(({ image_gdrive_url, ...r }) => ({
        ...r,
        image_url: driveImageUrl(image_gdrive_url),
        margin_pct: r.price
          ? Math.round(((r.price - r.hpp_asumsi) / r.price) * 1000) / 10
          : 0,
        revenue_share_pct: totalRev
          ? Math.round((r.revenue_idr / totalRev) * 1000) / 10
          : 0,
      })),
    });
  } catch (e) {
    next(e);
  }
});

const menuCreate = z.object({
  menu_name: z
    .string({ message: "Nama menu wajib diisi" })
    .trim()
    .min(2, "Nama menu minimal 2 huruf")
    .max(60, "Nama menu maksimal 60 karakter"),
  category: z.enum(["Kopi", "Non Kopi", "Botolan"], {
    message: "Pilih kategori menu",
  }),
  price: z
    .number({ message: "Harga harus angka" })
    .int("Harga harus bilangan bulat")
    .min(1000, "Harga minimal Rp 1.000")
    .max(1_000_000, "Harga maksimal Rp 1.000.000"),
  hpp_asumsi: z
    .number({ message: "Modal (HPP) harus angka" })
    .int("Modal (HPP) harus bilangan bulat")
    .min(0, "Modal (HPP) tidak boleh negatif")
    .max(1_000_000),
  image_url: z
    .string()
    .trim()
    .max(500, "Tautan foto terlalu panjang")
    .refine(
      (v) => v === "" || /^https:\/\//.test(v),
      "Tautan foto harus diawali https://",
    )
    .optional(),
});

router.post("/menu", async (req, res, next) => {
  try {
    const m = parse(menuCreate, req.body);
    if (m.hpp_asumsi > m.price)
      throw badRequest("Modal (HPP) tidak boleh lebih besar dari harga jual");
    const dup = await query(
      "SELECT 1 FROM menu WHERE LOWER(menu_name) = LOWER($1)",
      [m.menu_name],
    );
    if (dup.rows[0])
      return res.status(409).json({
        error: "DUPLICATE",
        message: `Menu bernama "${m.menu_name}" sudah ada`,
      });
    // Botolan dijual per botol, sisanya per cup
    const unit = m.category === "Botolan" ? "botol" : "cup";
    // menu_id berikutnya: MNU-<angka terbesar + 1>; ulangi bila bentrok dengan input bersamaan
    for (let attempt = 0; attempt < 3; attempt++) {
      const ids = await query("SELECT menu_id FROM menu");
      const next =
        ids.rows.reduce(
          (a, r) =>
            Math.max(
              a,
              parseInt(String(r.menu_id).replace(/\D/g, ""), 10) || 0,
            ),
          0,
        ) + 1;
      const menuId = `MNU-${String(next).padStart(2, "0")}`;
      try {
        const { rows } = await query(
          `INSERT INTO menu (menu_id, category, menu_name, unit_type, price, hpp_asumsi, image_gdrive_url, is_available)
           VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)
        RETURNING menu_id, menu_name, category, unit_type, price, hpp_asumsi, estimated_margin, is_available, image_gdrive_url`,
          [
            menuId,
            m.category,
            m.menu_name,
            unit,
            m.price,
            m.hpp_asumsi,
            m.image_url || null,
          ],
        );
        const { image_gdrive_url, ...row } = rows[0];
        return res.status(201).json({
          menu: { ...row, image_url: driveImageUrl(image_gdrive_url) },
        });
      } catch (e) {
        if (e.code !== "23505") throw e;
        if (String(e.constraint ?? e.detail ?? "").includes("menu_name"))
          return res.status(409).json({
            error: "DUPLICATE",
            message: `Menu bernama "${m.menu_name}" sudah ada`,
          });
      }
    }
    throw new Error("Gagal membuat ID menu, coba lagi");
  } catch (e) {
    next(e);
  }
});

const menuPatch = z
  .object({
    menu_name: z
      .string({ message: "Nama menu wajib diisi" })
      .trim()
      .min(2, "Nama menu minimal 2 huruf")
      .max(60, "Nama menu maksimal 60 karakter"),
    category: z.enum(["Kopi", "Non Kopi", "Botolan"], {
      message: "Pilih kategori menu",
    }),
    price: z
      .number({ message: "Harga harus angka" })
      .int("Harga harus bilangan bulat")
      .min(1000, "Harga minimal Rp 1.000")
      .max(1_000_000, "Harga maksimal Rp 1.000.000"),
    hpp_asumsi: z
      .number({ message: "HPP harus angka" })
      .int("HPP harus bilangan bulat")
      .min(0, "HPP tidak boleh negatif")
      .max(1_000_000),
    is_available: z.boolean({ message: "is_available harus true/false" }),
    image_url: z
      .string()
      .trim()
      .max(500, "Tautan foto terlalu panjang")
      .refine(
        (v) => v === "" || /^https:\/\//.test(v),
        "Tautan foto harus diawali https://",
      ),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Tidak ada perubahan yang dikirim");

router.patch("/menu/:menu_id", async (req, res, next) => {
  try {
    const patch = parse(menuPatch, req.body);
    const cur = await query(
      `SELECT menu_name, category, price, hpp_asumsi, image_gdrive_url
         FROM menu WHERE menu_id = $1`,
      [req.params.menu_id],
    );
    if (!cur.rows[0])
      return res
        .status(404)
        .json({ error: "NOT_FOUND", message: "Menu tidak ditemukan" });
    const current = cur.rows[0];
    const price = patch.price ?? current.price;
    const hpp = patch.hpp_asumsi ?? current.hpp_asumsi;
    const menuName = patch.menu_name ?? current.menu_name;
    const category = patch.category ?? current.category;
    // Hanya dicek saat angka diubah, agar saklar Tersedia/Habis tidak pernah tertahan data lama.
    const editsMoney =
      patch.price !== undefined || patch.hpp_asumsi !== undefined;
    if (editsMoney && hpp > price)
      throw badRequest("HPP tidak boleh lebih besar dari harga jual");
    const duplicate = await query(
      `SELECT 1 FROM menu
        WHERE LOWER(menu_name) = LOWER($1) AND menu_id <> $2`,
      [menuName, req.params.menu_id],
    );
    if (duplicate.rows[0])
      throw httpError(409, "DUPLICATE", `Menu bernama "${menuName}" sudah ada`);
    const imageUrl =
      patch.image_url === undefined
        ? current.image_gdrive_url
        : patch.image_url || null;
    try {
      const { rows } = await query(
        `UPDATE menu
            SET menu_name = $2, category = $3, unit_type = $4, price = $5,
                hpp_asumsi = $6, image_gdrive_url = $7,
                is_available = COALESCE($8, is_available)
          WHERE menu_id = $1
      RETURNING menu_id, menu_name, category, unit_type, price, hpp_asumsi,
                estimated_margin, is_available, image_gdrive_url`,
        [
          req.params.menu_id,
          menuName,
          category,
          category === "Botolan" ? "botol" : "cup",
          price,
          hpp,
          imageUrl,
          patch.is_available ?? null,
        ],
      );
      const { image_gdrive_url, ...menu } = rows[0];
      res.json({ menu: { ...menu, image_url: driveImageUrl(image_gdrive_url) } });
    } catch (e) {
      if (e.code === "23505")
        throw httpError(409, "DUPLICATE", `Menu bernama "${menuName}" sudah ada`);
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

router.delete("/menu/:menu_id", async (req, res, next) => {
  try {
    const id = req.params.menu_id;
    const found = await query("SELECT menu_name FROM menu WHERE menu_id = $1", [
      id,
    ]);
    if (!found.rows[0])
      throw httpError(404, "NOT_FOUND", "Menu tidak ditemukan");

    const used = await query(
      "SELECT 1 FROM transactions WHERE menu_id = $1 LIMIT 1",
      [id],
    );
    if (used.rows[0])
      throw httpError(
        409,
        "CONFLICT",
        "Menu ini punya riwayat penjualan sehingga tidak bisa dihapus. Tandai sebagai habis agar tidak muncul untuk dijual.",
      );

    try {
      await query("DELETE FROM menu WHERE menu_id = $1", [id]);
    } catch (e) {
      if (e.code === "23503")
        throw httpError(
          409,
          "CONFLICT",
          "Menu masih dipakai data lain sehingga tidak bisa dihapus.",
        );
      throw e;
    }
    res.json({ menu_id: id, message: `${found.rows[0].menu_name} dihapus.` });
  } catch (e) {
    next(e);
  }
});

export default router;
