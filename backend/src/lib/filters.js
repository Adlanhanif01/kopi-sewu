import { z } from "zod";
import { query } from "../db/pool.js";

// Filter umum dasbor admin: ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&cart_id=ALL|CRT-01
// Tanpa start/end -> otomatis seluruh rentang data yang ada di DB (MIN..MAX shift_date).

const validIso = (v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
  .refine(validIso, "Tanggal tidak valid");
export { isoDate };

export const periodSchema = z.object({
  start_date: isoDate.optional(),
  end_date: isoDate.optional(),
  cart_id: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,10}$/, "cart_id tidak valid")
    .default("ALL"),
});

export function badRequest(message) {
  const e = new Error(message);
  e.status = 400;
  e.code = "VALIDATION_ERROR";
  return e;
}

/** Parse zod; lempar 400 dengan pesan pertama yang ramah. */
export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) throw badRequest(r.error.issues[0].message);
  return r.data;
}

const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export { addDays };

/** Rentang tanggal data yang benar-benar ada (dari shifts). */
export async function dataRange() {
  const { rows } = await query(
    `SELECT to_char(MIN(shift_date),'YYYY-MM-DD') AS min, to_char(MAX(shift_date),'YYYY-MM-DD') AS max FROM shifts`,
  );
  return { min: rows[0]?.min ?? null, max: rows[0]?.max ?? null };
}

/**
 * Hasilkan filter siap pakai: { start, end, cart, range, hasData }.
 * Jika DB kosong, start/end memakai hari ini agar query tetap valid (hasilnya kosong).
 */
export async function resolvePeriod(rawQuery) {
  const p = parse(periodSchema, rawQuery);
  const range = await dataRange();
  const fallback = range.max ?? new Date().toISOString().slice(0, 10);
  const start = p.start_date ?? range.min ?? fallback;
  const end = p.end_date ?? range.max ?? fallback;
  if (start > end)
    throw badRequest("Tanggal mulai tidak boleh setelah tanggal akhir");
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  if (days > 3660) throw badRequest("Rentang tanggal maksimal 10 tahun");
  return {
    start,
    end,
    cart: p.cart_id.toUpperCase() === "ALL" ? "ALL" : p.cart_id,
    range,
    days,
    hasData: Boolean(range.min),
  };
}

// Potongan WHERE terparameterisasi. $1=start, $2=end, $3=cart
export const TX_WHERE = `t.transaction_timestamp >= $1::date AND t.transaction_timestamp < ($2::date + 1)
  AND ($3::text = 'ALL' OR t.cart_id = $3::text)`;
export const SHIFT_WHERE = `s.shift_date BETWEEN $1::date AND $2::date AND ($3::text = 'ALL' OR s.cart_id = $3::text)`;
export const params = (f) => [f.start, f.end, f.cart];

/** Bagian "hari ini" menurut WIB, terlepas dari zona waktu server. */
export const TODAY_WIB = `(now() AT TIME ZONE 'Asia/Jakarta')::date`;
