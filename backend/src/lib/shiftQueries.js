// Query bersama untuk shift. `q` = query() biasa atau q dari withTransaction().
import { plusMinute, normalizeClosing } from "./staffRules.js";

// Kolom tanggal/waktu di-cast ke text: driver pg mengubah TIMESTAMP tanpa zona menjadi Date
// berzona server, sehingga jam bisa bergeser bila server berzona UTC.
export const SHIFT_COLS = `shift_id, shift_date::text AS shift_date, cart_id, location_id,
  mode_operasi, start_time::text AS start_time, end_time::text AS end_time, weather,
  cup_dibawa, cup_sisa, botol_dibawa, botol_sisa, setoran_tunai_fisik, mutasi_qris_aktual, status`;

/** `lock: true` (hanya di dalam withTransaction) mengunci baris shift agar penjualan,
 *  ubah/hapus, dan penutupan shift tidak bisa saling menyalip saat stok dihitung. */
export async function findActiveShift(q, cartId, { lock = false } = {}) {
  const { rows } = await q(
    `SELECT ${SHIFT_COLS} FROM shifts
      WHERE cart_id = $1 AND status = 'aktif'
      ORDER BY start_time DESC LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [cartId],
  );
  return rows[0] ?? null;
}

/**
 * Shift 'aktif' dari hari-hari sebelumnya (staf lupa menutup) ditutup otomatis pada jam closing
 * hari itu. cup_sisa dibiarkan NULL -> terbaca "data_tidak_lengkap" (bukan 0, sesuai aturan DS).
 */
export async function closeStaleShifts(q, cartId, today, closingTime) {
  const { rows } = await q(
    `SELECT shift_id, shift_date::text AS shift_date, start_time::text AS start_time
       FROM shifts WHERE cart_id = $1 AND status = 'aktif' AND shift_date < $2`,
    [cartId, today],
  );
  for (const s of rows) {
    let end = `${s.shift_date} ${normalizeClosing(closingTime)}:00`;
    const start = s.start_time.slice(0, 19);
    if (end <= start) end = plusMinute(start);
    await q(
      `UPDATE shifts SET status = 'selesai', end_time = $2 WHERE shift_id = $1`,
      [s.shift_id, end],
    );
  }
  if (rows.length) {
    await q(
      `UPDATE carts SET is_active = FALSE, current_latitude = NULL, current_longitude = NULL,
              last_updated_at = NOW() WHERE cart_id = $1`,
      [cartId],
    );
  }
  return rows.length;
}

export async function shiftTransactions(q, shiftId) {
  const { rows } = await q(
    `SELECT transaction_id, qty, unit_type, total_price, payment_method
       FROM transactions WHERE shift_id = $1`,
    [shiftId],
  );
  return rows;
}
