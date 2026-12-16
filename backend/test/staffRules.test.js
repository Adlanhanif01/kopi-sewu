// Uji aturan murni portal staf (tanpa DB, tanpa jaringan).
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  wibParts,
  parseHHMM,
  closingInfo,
  lockState,
  LOCK,
  addDays,
  plusMinute,
  isRealDate,
  nextSeqId,
  parseItems,
  planNewLines,
  planEdit,
  summarize,
  reconcile,
} from "../src/lib/staffRules.js";
import {
  int,
  optInt,
  oneOf,
  optOneOf,
  text,
  parseBody,
} from "../src/lib/validate.js";

// 2026-12-06 13:57 WIB = 06:57 UTC
const at = (wib) => wibParts(new Date(`${wib.replace(" ", "T")}+07:00`));

test("wibParts: memakai WIB walau server berzona UTC, dan tidak pernah jam '24'", () => {
  assert.equal(
    wibParts(new Date("2026-12-06T06:57:10Z")).ts,
    "2026-12-06 13:57:10",
  );
  // 17:00 UTC = 00:00 WIB hari berikutnya
  const p = wibParts(new Date("2026-12-06T17:00:00Z"));
  assert.equal(p.date, "2026-12-07");
  assert.equal(p.time, "00:00:00");
});

test("parseHHMM & closingInfo", () => {
  assert.equal(parseHHMM("22:00"), 1320);
  assert.equal(parseHHMM("9:05"), 545);
  assert.equal(parseHHMM("25:00"), null);
  assert.equal(parseHHMM("abc"), null);
  const open = closingInfo(at("2026-12-06 21:30:00"), "22:00");
  assert.deepEqual(open, {
    closing_time: "22:00",
    is_closed: false,
    minutes_left: 30,
  });
  assert.equal(closingInfo(at("2026-12-06 22:00:00"), "22:00").is_closed, true);
  assert.equal(closingInfo(at("2026-12-06 23:10:00"), "22:00").minutes_left, 0);
  // konfigurasi salah -> jatuh ke 22:00, bukan crash
  assert.equal(
    closingInfo(at("2026-12-06 10:00:00"), "ngawur").closing_time,
    "22:00",
  );
});

test("lockState: editable hanya jika hari ini + shift aktif + sebelum closing", () => {
  const t = at("2026-12-06 15:00:00");
  const ok = lockState(
    { txDate: "2026-12-06", shiftStatus: "aktif" },
    t,
    "22:00",
  );
  assert.deepEqual([ok.editable, ok.reason, ok.message], [true, null, null]);

  const ended = lockState(
    { txDate: "2026-12-06", shiftStatus: "selesai" },
    t,
    "22:00",
  );
  assert.equal(ended.editable, false);
  assert.equal(ended.reason, LOCK.SHIFT_ENDED);

  const past = lockState(
    { txDate: "2026-12-05", shiftStatus: "aktif" },
    t,
    "22:00",
  );
  assert.equal(past.reason, LOCK.PAST_DAY);

  const late = lockState(
    { txDate: "2026-12-06", shiftStatus: "aktif" },
    at("2026-12-06 22:00:00"),
    "22:00",
  );
  assert.equal(late.reason, LOCK.AFTER_CLOSING);
  assert.match(late.message, /22:00/);
});

test("lockState: tepat 1 menit sebelum closing masih boleh, tepat jam closing terkunci", () => {
  const tx = { txDate: "2026-12-06", shiftStatus: "aktif" };
  assert.equal(
    lockState(tx, at("2026-12-06 21:59:59"), "22:00").editable,
    true,
  );
  assert.equal(
    lockState(tx, at("2026-12-06 22:00:00"), "22:00").editable,
    false,
  );
});

test("lockState: lewat tengah malam, transaksi kemarin terkunci walau shift masih 'aktif'", () => {
  const r = lockState(
    { txDate: "2026-12-06", shiftStatus: "aktif" },
    at("2026-12-07 00:05:00"),
    "22:00",
  );
  assert.equal(r.reason, LOCK.PAST_DAY);
});

test("addDays, plusMinute, isRealDate, nextSeqId", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(plusMinute("2026-12-06 23:59:30"), "2026-12-07 00:00:30");
  assert.ok(isRealDate("2026-12-06"));
  assert.ok(!isRealDate("2026-02-30"));
  assert.ok(!isRealDate("06-12-2026"));
  assert.ok(!isRealDate(undefined));
  assert.equal(nextSeqId("TRX-", "TRX-019886", 6), "TRX-019887");
  assert.equal(nextSeqId("TRX-", null, 6), "TRX-000001");
  assert.equal(
    nextSeqId("SHF-20261206-", "SHF-20261206-0009", 4),
    "SHF-20261206-0010",
  );
});

const MENU = {
  "MNU-02": {
    menu_id: "MNU-02",
    menu_name: "Kopi Susu",
    category: "Kopi",
    unit_type: "cup",
    price: 15000,
    hpp_asumsi: 6800,
    is_available: true,
  },
  "MNU-13": {
    menu_id: "MNU-13",
    menu_name: "Botolan 1 Liter",
    category: "Botolan",
    unit_type: "botol",
    price: 75000,
    hpp_asumsi: 30000,
    is_available: true,
  },
  "MNU-99": {
    menu_id: "MNU-99",
    menu_name: "Habis",
    category: "Kopi",
    unit_type: "cup",
    price: 10000,
    hpp_asumsi: 5000,
    is_available: false,
  },
};

test("parseItems: gabung item kembar, tolak qty/format tidak valid", () => {
  assert.deepEqual(
    parseItems([
      { menu_id: "MNU-02", qty: 2 },
      { menu_id: " MNU-02 ", qty: 1 },
    ]),
    [{ menu_id: "MNU-02", qty: 3 }],
  );
  const bad = [
    undefined,
    [],
    [{ menu_id: "", qty: 1 }],
    [{ menu_id: "A", qty: 0 }],
    [{ menu_id: "A", qty: 1.5 }],
    [{ menu_id: "A", qty: "2" }],
    [
      { menu_id: "A", qty: 60 },
      { menu_id: "A", qty: 60 },
    ],
  ];
  for (const b of bad)
    assert.throws(
      () => parseItems(b),
      (e) => e.status === 400 && e.code === "VALIDATION_ERROR",
      JSON.stringify(b),
    );
});

test("planNewLines: harga/HPP/kategori dihitung dari menu, qty>=15 jadi bulk_order", () => {
  const [a, b] = planNewLines(
    [
      { menu_id: "MNU-02", qty: 2 },
      { menu_id: "MNU-13", qty: 15 },
    ],
    MENU,
  );
  assert.equal(a.unit_price, 15000);
  assert.equal(a.total_price, 30000);
  assert.equal(a.hpp_asumsi_total, 13600);
  assert.equal(a.order_type, "reguler");
  assert.equal(b.unit_type, "botol");
  assert.equal(b.order_type, "bulk_order");
  assert.throws(
    () => planNewLines([{ menu_id: "NOPE", qty: 1 }], MENU),
    (e) => e.status === 400,
  );
  assert.throws(
    () => planNewLines([{ menu_id: "MNU-99", qty: 1 }], MENU),
    (e) => e.status === 409,
  );
});

const TX = {
  menu_id: "MNU-02",
  menu_name: "Kopi Susu",
  category: "Kopi",
  unit_type: "cup",
  qty: 2,
  unit_price: 14000 /* harga lama, menu kini 15000 */,
  total_price: 28000,
  hpp_asumsi_total: 13600,
  payment_method: "Tunai",
  order_type: "reguler",
};

test("planEdit: ubah qty pada menu yang sama mempertahankan harga lama", () => {
  const { next, changed } = planEdit(TX, { qty: 3 }, MENU);
  assert.equal(changed, true);
  assert.equal(next.unit_price, 14000);
  assert.equal(next.total_price, 42000);
  assert.equal(next.hpp_asumsi_total, 20400);
});

test("planEdit: ganti menu memakai harga/HPP menu baru; qty 15+ jadi bulk", () => {
  const { next } = planEdit(TX, { menu_id: "MNU-13", qty: 15 }, MENU);
  assert.equal(next.menu_name, "Botolan 1 Liter");
  assert.equal(next.unit_type, "botol");
  assert.equal(next.total_price, 15 * 75000);
  assert.equal(next.order_type, "bulk_order");
});

test("planEdit: tanpa perubahan -> changed=false; menu habis/tidak ada ditolak", () => {
  assert.equal(
    planEdit(TX, { qty: 2, payment_method: "Tunai" }, MENU).changed,
    false,
  );
  assert.equal(planEdit(TX, { payment_method: "QRIS" }, MENU).changed, true);
  assert.throws(
    () => planEdit(TX, { menu_id: "MNU-99" }, MENU),
    (e) => e.status === 409,
  );
  assert.throws(
    () => planEdit(TX, { menu_id: "NOPE" }, MENU),
    (e) => e.status === 400,
  );
});

test("summarize memisahkan cup/botol dan tunai/QRIS", () => {
  const s = summarize([
    { qty: 2, unit_type: "cup", total_price: 30000, payment_method: "Tunai" },
    { qty: 1, unit_type: "botol", total_price: 75000, payment_method: "QRIS" },
    { qty: 3, unit_type: "cup", total_price: 45000, payment_method: "QRIS" },
  ]);
  assert.deepEqual(s, {
    transaction_count: 3,
    total_qty: 6,
    cups: 5,
    bottles: 1,
    omzet: 150000,
    tunai: 30000,
    qris: 120000,
  });
});

test("reconcile: sesuai aturan DS (cocok / perlu_cek / selisih_tinggi / data_tidak_lengkap)", () => {
  const rows = [
    { qty: 10, unit_type: "cup", total_price: 150000, payment_method: "Tunai" },
    { qty: 1, unit_type: "botol", total_price: 75000, payment_method: "QRIS" }, // tidak mengurangi stok cup
  ];
  const sh = (o) => ({
    cup_dibawa: 20,
    cup_sisa: 10,
    setoran_tunai_fisik: 150000,
    mutasi_qris_aktual: 75000,
    ...o,
  });
  assert.equal(reconcile(sh({}), rows).status, "cocok");
  assert.equal(reconcile(sh({}), rows).cup_tercatat_sistem, 10);
  assert.equal(reconcile(sh({ cup_sisa: 9 }), rows).status, "perlu_cek"); // selisih cup 1
  assert.equal(
    reconcile(sh({ setoran_tunai_fisik: 140000 }), rows).status,
    "perlu_cek",
  ); // 10.000
  assert.equal(
    reconcile(sh({ setoran_tunai_fisik: 145000 }), rows).status,
    "cocok",
  ); // 5.000 masih cocok
  assert.equal(reconcile(sh({ cup_sisa: 7 }), rows).status, "selisih_tinggi"); // selisih cup 3
  assert.equal(
    reconcile(sh({ setoran_tunai_fisik: 100000 }), rows).status,
    "selisih_tinggi",
  ); // 50.000
  assert.equal(
    reconcile(sh({ cup_sisa: null }), rows).status,
    "data_tidak_lengkap",
  ); // JANGAN dianggap 0
  assert.equal(reconcile(sh({ cup_sisa: null }), rows).selisih_cup, null);
  // setoran tidak diisi -> kas tidak ikut dinilai
  assert.equal(
    reconcile(sh({ setoran_tunai_fisik: null }), rows).selisih_tunai_idr,
    null,
  );
});

test("validate: pesan Indonesia, termasuk field yang hilang", () => {
  const schema = z.object({
    a: int("Sisa cup", 0, 500),
    b: optInt("Setoran", 0, 99999999),
    c: oneOf("Metode pembayaran", ["Tunai", "QRIS"]),
    d: optOneOf("Cuaca", ["Cerah", "Hujan"]),
    e: text("Lokasi", 10),
  });
  const ok = parseBody(schema, { a: 5, c: "QRIS", e: "  LOC-01 " });
  assert.deepEqual(ok, { a: 5, b: null, c: "QRIS", d: null, e: "LOC-01" });

  const msg = (b) => {
    try {
      parseBody(schema, b);
    } catch (e) {
      return [e.status, e.code, e.message];
    }
  };
  assert.deepEqual(msg({ c: "QRIS", e: "x" }), [
    400,
    "VALIDATION_ERROR",
    "Sisa cup harus bilangan bulat 0–500",
  ]);
  assert.match(
    msg({ a: 1, c: "", e: "x" })[2],
    /Metode pembayaran wajib Tunai atau QRIS/,
  );
  assert.match(msg({ a: 1, c: "Tunai" })[2], /Lokasi wajib diisi/);
  assert.match(
    msg({ a: 1, c: "Tunai", e: "x".repeat(11) })[2],
    /terlalu panjang/,
  );
  assert.match(msg({ a: 1.5, c: "Tunai", e: "x" })[2], /bilangan bulat/);
  assert.match(msg({ a: 1, b: -1, c: "Tunai", e: "x" })[2], /Setoran/);
  assert.match(msg({ a: 1, c: "Tunai", d: "Salju", e: "x" })[2], /Cuaca/);
});
