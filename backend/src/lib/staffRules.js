// Aturan bisnis portal staf. MURNI (tanpa DB/Express) supaya mudah diuji.
//
// ATURAN KUNCI RIWAYAT TRANSAKSI
// Sebuah transaksi hanya boleh diubah/dihapus staf jika SEMUA benar:
//   1. tanggal transaksi = hari ini (WIB)           -> hari kemarin & sebelumnya read-only
//   2. shift pemilik transaksi masih 'aktif'         -> "Selesai Shift" langsung mengunci
//   3. jam sekarang (WIB) < jam closing              -> lewat closing, terkunci walau shift belum ditutup
import { httpError } from "./httpError.js";
import { now } from "./clock.js";

export const TZ = "Asia/Jakarta";

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Waktu dinding WIB: { date:'2026-12-06', time:'13:57:00', ts:'2026-12-06 13:57:00', minutes:837 } */
export function wibParts(d = now()) {
  const p = Object.fromEntries(
    partsFmt.formatToParts(d).map((x) => [x.type, x.value]),
  );
  const date = `${p.year}-${p.month}-${p.day}`;
  const time = `${p.hour}:${p.minute}:${p.second}`;
  return {
    date,
    time,
    ts: `${date} ${time}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** "22:00" -> 1320. Format salah -> null. */
export function parseHHMM(s) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(s ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const DEFAULT_CLOSING = "22:00";
export function normalizeClosing(s) {
  const mins = parseHHMM(s);
  if (mins === null) return DEFAULT_CLOSING;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/** { closing_time:'22:00', is_closed, minutes_left } */
export function closingInfo(nowParts, closingTime) {
  const closing = normalizeClosing(closingTime);
  const limit = parseHHMM(closing);
  const isClosed = nowParts.minutes >= limit;
  return {
    closing_time: closing,
    is_closed: isClosed,
    minutes_left: isClosed ? 0 : limit - nowParts.minutes,
  };
}

export const LOCK = {
  PAST_DAY: "PAST_DAY",
  SHIFT_ENDED: "SHIFT_ENDED",
  AFTER_CLOSING: "AFTER_CLOSING",
};

export function lockMessage(reason, closingTime) {
  switch (reason) {
    case LOCK.PAST_DAY:
      return "Transaksi hari sebelumnya sudah dikunci dan hanya bisa dilihat.";
    case LOCK.SHIFT_ENDED:
      return "Shift sudah diselesaikan, transaksinya dikunci.";
    case LOCK.AFTER_CLOSING:
      return `Sudah lewat jam closing (${normalizeClosing(closingTime)}), transaksi dikunci.`;
    default:
      return null;
  }
}

/** Menentukan apakah transaksi masih boleh diubah staf. */
export function lockState({ txDate, shiftStatus }, nowParts, closingTime) {
  let reason = null;
  if (txDate !== nowParts.date) reason = LOCK.PAST_DAY;
  else if (shiftStatus !== "aktif") reason = LOCK.SHIFT_ENDED;
  else if (closingInfo(nowParts, closingTime).is_closed)
    reason = LOCK.AFTER_CLOSING;
  return {
    editable: reason === null,
    reason,
    message: lockMessage(reason, closingTime),
  };
}

// ---------- tanggal & ID ----------
const isoToUtc = (ts) => new Date(`${ts.replace(" ", "T")}Z`);
const utcToIso = (d) => d.toISOString().slice(0, 19).replace("T", " ");

export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function plusMinute(ts) {
  return utcToIso(new Date(isoToUtc(ts).getTime() + 60_000));
}

export function isRealDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** nextSeqId('TRX-', 'TRX-000041', 6) -> 'TRX-000042' */
export function nextSeqId(prefix, lastId, width) {
  const n = lastId ? parseInt(String(lastId).slice(prefix.length), 10) : 0;
  return `${prefix}${String((Number.isFinite(n) ? n : 0) + 1).padStart(width, "0")}`;
}

// ---------- transaksi ----------
export const orderTypeFor = (qty) => (qty >= 15 ? "bulk_order" : "reguler");

/** Validasi + gabungkan item kembar. Harga TIDAK diterima dari klien. */
export function parseItems(items) {
  if (!Array.isArray(items) || items.length === 0)
    throw httpError(400, "VALIDATION_ERROR", "Pilih minimal 1 menu");
  if (items.length > 30)
    throw httpError(400, "VALIDATION_ERROR", "Maksimal 30 menu per transaksi");
  const merged = new Map();
  for (const it of items) {
    const id = typeof it?.menu_id === "string" ? it.menu_id.trim() : "";
    if (!id) throw httpError(400, "VALIDATION_ERROR", "Menu tidak valid");
    if (!Number.isInteger(it.qty) || it.qty < 1)
      throw httpError(
        400,
        "VALIDATION_ERROR",
        "Jumlah harus bilangan bulat minimal 1",
      );
    merged.set(id, (merged.get(id) ?? 0) + it.qty);
  }
  for (const q of merged.values())
    if (q > 100)
      throw httpError(400, "VALIDATION_ERROR", "Jumlah per menu maksimal 100");
  return [...merged].map(([menu_id, qty]) => ({ menu_id, qty }));
}

/** Baris transaksi baru. Semua angka dihitung dari tabel menu (bukan dari klien). */
export function planNewLines(items, menuById) {
  return items.map(({ menu_id, qty }) => {
    const m = menuById[menu_id];
    if (!m)
      throw httpError(
        400,
        "VALIDATION_ERROR",
        `Menu ${menu_id} tidak ditemukan`,
      );
    if (!m.is_available)
      throw httpError(409, "MENU_UNAVAILABLE", `${m.menu_name} sedang habis`);
    return {
      menu_id: m.menu_id,
      menu_name: m.menu_name,
      category: m.category,
      unit_type: m.unit_type,
      qty,
      unit_price: m.price,
      total_price: qty * m.price,
      hpp_asumsi_total: qty * m.hpp_asumsi,
      order_type: orderTypeFor(qty),
    };
  });
}

/**
 * Rencana edit satu baris. Jika menu TIDAK diganti, harga satuan & HPP lama dipertahankan
 * (harga menu yang berubah setelahnya tidak boleh menghitung ulang penjualan lama).
 */
export function planEdit(tx, patch, menuById) {
  const menuId = patch.menu_id ?? tx.menu_id;
  const qty = patch.qty ?? tx.qty;
  const payment = patch.payment_method ?? tx.payment_method;

  let base;
  if (menuId === tx.menu_id) {
    base = {
      menu_name: tx.menu_name,
      category: tx.category,
      unit_type: tx.unit_type,
      unit_price: tx.unit_price,
      hpp_unit: tx.qty > 0 ? tx.hpp_asumsi_total / tx.qty : 0,
    };
  } else {
    const m = menuById[menuId];
    if (!m) throw httpError(400, "VALIDATION_ERROR", "Menu tidak ditemukan");
    if (!m.is_available)
      throw httpError(409, "MENU_UNAVAILABLE", `${m.menu_name} sedang habis`);
    base = {
      menu_name: m.menu_name,
      category: m.category,
      unit_type: m.unit_type,
      unit_price: m.price,
      hpp_unit: m.hpp_asumsi,
    };
  }
  const next = {
    menu_id: menuId,
    menu_name: base.menu_name,
    category: base.category,
    unit_type: base.unit_type,
    qty,
    unit_price: base.unit_price,
    total_price: qty * base.unit_price,
    hpp_asumsi_total: Math.round(base.hpp_unit * qty),
    payment_method: payment,
    order_type: orderTypeFor(qty),
  };
  const changed =
    next.menu_id !== tx.menu_id ||
    next.qty !== tx.qty ||
    next.payment_method !== tx.payment_method;
  return { next, changed };
}

/** Ringkasan sekumpulan baris transaksi. */
export function summarize(rows) {
  const s = {
    transaction_count: rows.length,
    total_qty: 0,
    cups: 0,
    bottles: 0,
    omzet: 0,
    tunai: 0,
    qris: 0,
  };
  for (const r of rows) {
    s.total_qty += r.qty;
    if (r.unit_type === "cup") s.cups += r.qty;
    else s.bottles += r.qty;
    s.omzet += r.total_price;
    if (r.payment_method === "Tunai") s.tunai += r.total_price;
    else if (r.payment_method === "QRIS") s.qris += r.total_price;
  }
  return s;
}

// ---------- stok bawaan ----------
// Sisa cup/botol TIDAK diinput staf: selalu = dibawa - tercatat terjual, dihitung di server.
const usedByUnit = (rows) => {
  const s = summarize(rows);
  return { cup: s.cups, botol: s.bottles };
};

export function stockOf(shift, rows) {
  const used = usedByUnit(rows);
  return {
    cup_terjual: used.cup,
    botol_terjual: used.botol,
    cup_sisa: Math.max(0, shift.cup_dibawa - used.cup),
    botol_sisa: Math.max(0, (shift.botol_dibawa ?? 0) - used.botol),
  };
}

/** Tolak perubahan yang membuat penjualan melebihi stok bawaan (mengurangi selalu boleh). */
export function assertStock(shift, before, after) {
  const was = usedByUnit(before);
  const will = usedByUnit(after);
  for (const unit of ["cup", "botol"]) {
    const brought = shift[`${unit}_dibawa`] ?? 0;
    if (will[unit] > brought && will[unit] > was[unit]) {
      throw httpError(
        409,
        "STOCK_EXCEEDED",
        `Stok ${unit} tidak cukup: sisa ${Math.max(0, brought - was[unit])} dari ${brought} yang dibawa.`,
      );
    }
  }
}

/**
 * Rekonsiliasi shift sesuai aturan tim DS (docs/handoff-ds, bagian 3 no. 4).
 * Hanya menu unit 'cup' yang dibandingkan dengan stok cup; botol tidak mengurangi stok cup.
 */
export function reconcile(shift, rows) {
  const cupTercatat = rows
    .filter((r) => r.unit_type === "cup")
    .reduce((a, r) => a + r.qty, 0);
  const expectedTunai = rows
    .filter((r) => r.payment_method === "Tunai")
    .reduce((a, r) => a + r.total_price, 0);
  const expectedQris = rows
    .filter((r) => r.payment_method === "QRIS")
    .reduce((a, r) => a + r.total_price, 0);

  const base = {
    cup_dibawa: shift.cup_dibawa,
    cup_sisa: shift.cup_sisa,
    cup_tercatat_sistem: cupTercatat,
    expected_tunai_sistem: expectedTunai,
    expected_qris_sistem: expectedQris,
    setoran_tunai_fisik: shift.setoran_tunai_fisik,
    mutasi_qris_aktual: shift.mutasi_qris_aktual,
  };
  if (shift.cup_sisa === null || shift.cup_sisa === undefined) {
    return {
      ...base,
      cup_terpakai_fisik: null,
      selisih_cup: null,
      selisih_tunai_idr: null,
      selisih_qris_idr: null,
      status: "data_tidak_lengkap",
    };
  }
  const terpakai = shift.cup_dibawa - shift.cup_sisa;
  const selisihCup = terpakai - cupTercatat;
  const selisihTunai =
    shift.setoran_tunai_fisik == null
      ? null
      : shift.setoran_tunai_fisik - expectedTunai;
  const selisihQris =
    shift.mutasi_qris_aktual == null
      ? null
      : shift.mutasi_qris_aktual - expectedQris;

  const absCup = Math.abs(selisihCup);
  const absTunai = selisihTunai === null ? 0 : Math.abs(selisihTunai);
  let status = "cocok";
  if (absCup >= 3 || absTunai > 30000) status = "selisih_tinggi";
  else if (absCup >= 1 || absTunai > 5000) status = "perlu_cek";
  return {
    ...base,
    cup_terpakai_fisik: terpakai,
    selisih_cup: selisihCup,
    selisih_tunai_idr: selisihTunai,
    selisih_qris_idr: selisihQris,
    status,
  };
}
