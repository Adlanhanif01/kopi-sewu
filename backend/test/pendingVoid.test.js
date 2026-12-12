// Uji alur harian staf: shift -> transaksi -> ubah/hapus -> penguncian (shift selesai / jam closing).
// DB in-memory via pg-mem; "jam sekarang" dikendalikan lewat setClock.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";
import bcrypt from "bcryptjs";

process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.USE_MOCK_DATA = "true";
process.env.NODE_ENV = "test";
process.env.STAFF_CLOSING_TIME = "22:00";

let server, base, rani, budi, admin, setClock, db;
const at = (wib) => setClock(() => new Date(`${wib.replace(" ", "T")}+07:00`));

before(async () => {
  const { setPool } = await import("../src/db/pool.js");
  ({ setClock } = await import("../src/lib/clock.js"));
  const { createApp } = await import("../src/app.js");
  db = newDb();
  db.public.none(`
    CREATE TABLE locations (location_id varchar(10) PRIMARY KEY, location_name varchar(80) NOT NULL, area varchar(60) NOT NULL,
      latitude numeric NOT NULL, longitude numeric NOT NULL);
    CREATE TABLE carts (cart_id varchar(10) PRIMARY KEY, cart_name varchar(50) NOT NULL, unit_type varchar(25) NOT NULL,
      staff_alias varchar(30), home_location_id varchar(10), default_mode varchar(15) NOT NULL, cup_capacity integer NOT NULL,
      is_authorized boolean NOT NULL DEFAULT true, is_active boolean NOT NULL DEFAULT false, current_location_id varchar(10),
      current_latitude numeric, current_longitude numeric, last_updated_at timestamptz);
    CREATE TABLE users (user_id varchar(15) PRIMARY KEY, full_name varchar(80) NOT NULL, username varchar(40) UNIQUE NOT NULL,
      password_hash text NOT NULL, role varchar(15) NOT NULL, assigned_cart_id varchar(10), is_account_active boolean NOT NULL DEFAULT true);
    CREATE TABLE menu (menu_id varchar(10) PRIMARY KEY, category varchar(20) NOT NULL, menu_name varchar(60) NOT NULL, unit_type varchar(10) NOT NULL,
      price integer NOT NULL, hpp_asumsi integer NOT NULL, image_gdrive_url text, is_available boolean NOT NULL DEFAULT true);
    CREATE TABLE shifts (shift_id varchar(20) PRIMARY KEY, shift_date varchar(10) NOT NULL, cart_id varchar(10) NOT NULL, staff_user_id varchar(15),
      location_id varchar(10) NOT NULL, mode_operasi varchar(15) NOT NULL, start_time varchar(30) NOT NULL, end_time varchar(30), weather varchar(15),
      cup_dibawa integer NOT NULL, cup_sisa integer, botol_dibawa integer DEFAULT 0, botol_sisa integer, setoran_tunai_fisik integer, mutasi_qris_aktual integer, status varchar(15) NOT NULL DEFAULT 'aktif');
    CREATE TABLE transactions (transaction_id varchar(15) PRIMARY KEY, shift_id varchar(20) NOT NULL, staff_user_id varchar(15),
      transaction_timestamp varchar(30) NOT NULL, cart_id varchar(10) NOT NULL, location_id varchar(10) NOT NULL, menu_id varchar(10) NOT NULL,
      menu_name varchar(60) NOT NULL, category varchar(20) NOT NULL, unit_type varchar(10) NOT NULL, qty integer NOT NULL, unit_price integer NOT NULL,
      total_price integer NOT NULL, hpp_asumsi_total integer NOT NULL, payment_method varchar(20) NOT NULL, order_type varchar(15) NOT NULL DEFAULT 'reguler');
    CREATE TABLE transaction_spreadsheet_sync (
      transaction_id varchar(15) PRIMARY KEY, version bigint NOT NULL DEFAULT 1, synced_version bigint NOT NULL DEFAULT 0,
      attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(),
      locked_until timestamptz, lock_token varchar(36), last_error text, last_synced_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE transaction_audit_log (audit_id serial PRIMARY KEY, transaction_id varchar(15) NOT NULL, shift_id varchar(20), action varchar(10) NOT NULL,
      actor_user_id varchar(15), before_data jsonb, after_data jsonb, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE transaction_void_requests (request_id serial PRIMARY KEY, transaction_id varchar(15) NOT NULL, shift_id varchar(20) NOT NULL,
      cart_id varchar(10) NOT NULL, detail text NOT NULL, reason text NOT NULL, requested_by varchar(15), status varchar(10) NOT NULL DEFAULT 'pending',
      decided_by varchar(15), decided_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
      request_type varchar(10) NOT NULL DEFAULT 'void', new_data jsonb);
    INSERT INTO locations VALUES ('LOC-01','Outlet','Tiban',1.1,103.9), ('LOC-02','Tiban Centre','Tiban',1.12,103.95);
    INSERT INTO carts (cart_id, cart_name, unit_type, home_location_id, default_mode, cup_capacity) VALUES
      ('CRT-00','Outlet','outlet_tetap','LOC-01','tetap',120),
      ('CRT-01','Gerobak 01','gerobak_keliling','LOC-02','mangkal',80);
    INSERT INTO menu VALUES ('MNU-02','Kopi','Kopi Susu','cup',15000,6800,NULL,true), ('MNU-03','Kopi','Americano','cup',15000,6000,NULL,true);`);
  const h = await bcrypt.hash("rahasia123", 4);
  db.public.none(`INSERT INTO users VALUES
    ('ADM1','Admin','admin1','${h}','admin',NULL,true),
    ('STF-001','Rani','rani','${h}','staff','CRT-01',true),
    ('STF-002','Budi','budi','${h}','staff','CRT-00',true)`);
  const { Pool } = db.adapters.createPg();
  setPool(new Pool());
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
  const login = async (u) =>
    (
      await (
        await fetch(`${base}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: u, password: "rahasia123" }),
        })
      ).json()
    ).token;
  [rani, budi, admin] = await Promise.all([
    login("rani"),
    login("budi"),
    login("admin1"),
  ]);
});
after(() => server?.close());

const call = (method, p, token, body) =>
  fetch(base + p, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: body && JSON.stringify(body),
  }).then(async (r) => ({ status: r.status, body: await r.json() }));

const item = (qty = 2, menu_id = "MNU-02") => ({ menu_id, qty });
const sale = (extra = {}) => ({
  payment_method: "Tunai",
  items: [item()],
  ...extra,
});

test("pending_void_count: tampil di shift aktif dan hasil selesai shift", async () => {
  at("2026-12-10 08:00:00");
  assert.equal(
    (await call("POST", "/shifts/start", budi, { cup_dibawa: 20 })).status,
    201,
  );
  const cur0 = await call("GET", "/shifts/current", budi);
  assert.equal(cur0.body.shift.pending_void_count, 0);
  const sale1 = await call("POST", "/transactions", budi, sale());
  assert.equal(sale1.status, 201);
  const v = await call(
    "POST",
    `/transactions/${sale1.body.transaction_id}/void`,
    budi,
    { reason: "salah menu" },
  );
  assert.equal(v.status, 201);
  const cur1 = await call("GET", "/shifts/current", budi);
  assert.equal(cur1.body.shift.pending_void_count, 1);
  const end = await call("POST", "/shifts/end", budi, {});
  assert.equal(end.status, 200);
  assert.equal(end.body.pending_void_count, 1);
});

test("ajukan perubahan: tidak berlaku sebelum admin setuju, lalu tercatat di audit", async () => {
  at("2026-12-11 08:00:00");
  assert.equal(
    (await call("POST", "/shifts/start", budi, { cup_dibawa: 20 })).status,
    201,
  );
  const sold = await call(
    "POST",
    "/transactions",
    budi,
    sale({ items: [item(2, "MNU-02")] }),
  );
  const id = sold.body.transaction_id;

  // validasi: tanpa alasan / tanpa perubahan ditolak
  assert.equal(
    (await call("POST", `/transactions/${id}/edit`, budi, { qty: 3 })).status,
    400,
  );
  assert.equal(
    (
      await call("POST", `/transactions/${id}/edit`, budi, {
        reason: "salah jumlah",
        qty: 2,
      })
    ).status,
    400,
  );

  const r = await call("POST", `/transactions/${id}/edit`, budi, {
    reason: "salah jumlah dan menu",
    menu_id: "MNU-03",
    qty: 3,
    payment_method: "QRIS",
  });
  assert.equal(r.status, 201);
  // belum berlaku
  let day = (await call("GET", "/transactions", budi)).body;
  assert.equal(day.rows[0].menu_id, "MNU-02");
  assert.equal(day.rows[0].qty, 2);
  assert.equal(day.rows[0].pending_request, "edit");
  // tidak bisa dobel ajukan
  assert.equal(
    (
      await call("POST", `/transactions/${id}/edit`, budi, {
        reason: "ulang lagi",
        qty: 4,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call("POST", `/transactions/${id}/void`, budi, {
        reason: "batal saja",
      })
    ).status,
    409,
  );

  const list = (await call("GET", "/admin/void-requests", admin)).body.rows;
  const req = list.find((x) => x.transaction_id === id);
  assert.equal(req.request_type, "edit");
  assert.equal(
    (
      await call("POST", `/admin/void-requests/${req.request_id}`, admin, {
        approve: true,
      })
    ).status,
    200,
  );

  day = (await call("GET", "/transactions", budi)).body;
  assert.equal(day.rows[0].menu_id, "MNU-03");
  assert.equal(day.rows[0].qty, 3);
  assert.equal(day.rows[0].total_price, 45000);
  assert.equal(day.rows[0].payment_method, "QRIS");
  assert.equal(day.rows[0].pending_request, null);
  const audit = await db.public.many(
    "SELECT action, before_data, after_data FROM transaction_audit_log",
  );
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, "update");
});

test("notifikasi rider: shift berakhir + keputusan admin (setuju/tolak)", async () => {
  at("2026-12-12 09:00:00");
  assert.equal(
    (await call("POST", "/shifts/start", budi, { cup_dibawa: 20 })).status,
    201,
  );
  const a = (await call("POST", "/transactions", budi, sale())).body
    .transaction_id;
  const b = (await call("POST", "/transactions", budi, sale())).body
    .transaction_id;
  await call("POST", `/transactions/${a}/void`, budi, {
    reason: "salah input",
  });
  await call("POST", `/transactions/${b}/edit`, budi, {
    reason: "salah jumlah",
    qty: 1,
  });
  // belum diputuskan: belum ada notifikasi keputusan
  let n = (await call("GET", "/transactions/notifications", budi)).body.items;
  const before = n.filter((x) => x.kind === "request_decided").length; // sisa tes sebelumnya

  const list = (await call("GET", "/admin/void-requests", admin)).body.rows;
  const ra = list.find((x) => x.transaction_id === a);
  const rb = list.find((x) => x.transaction_id === b);
  await call("POST", `/admin/void-requests/${ra.request_id}`, admin, {
    approve: true,
  });
  await call("POST", `/admin/void-requests/${rb.request_id}`, admin, {
    approve: false,
  });
  await call("POST", "/shifts/end", budi, {});

  n = (await call("GET", "/transactions/notifications", budi)).body.items;
  const decided = n.filter((x) => x.kind === "request_decided");
  assert.equal(decided.length - before, 2);
  assert.ok(decided.some((x) => x.type === "void" && x.status === "approved"));
  assert.ok(decided.some((x) => x.type === "edit" && x.status === "rejected"));
  const ended = n.find((x) => x.kind === "shift_ended");
  assert.ok(ended && /^\d\d:\d\d$/.test(ended.time) && ended.auto === false);
  // rider lain tidak melihat notifikasi gerobak ini
  assert.equal(
    (await call("GET", "/transactions/notifications", rani)).body.items.filter(
      (x) => x.kind === "request_decided",
    ).length,
    0,
  );
});

test("izin gerobak dicabut admin: tidak bisa mulai shift / catat transaksi, tapi shift bisa diselesaikan", async () => {
  at("2026-12-12 10:00:00");
  db.public.none(
    "UPDATE carts SET is_authorized = false WHERE cart_id = 'CRT-01'",
  );
  const blocked = await call("POST", "/shifts/start", rani, { cup_dibawa: 10 });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error, "CART_BLOCKED");

  db.public.none(
    "UPDATE carts SET is_authorized = true WHERE cart_id = 'CRT-01'",
  );
  assert.equal(
    (await call("POST", "/shifts/start", rani, { cup_dibawa: 10 })).status,
    201,
  );
  assert.equal(
    (await call("GET", "/shifts/current", rani)).body.cart.is_authorized,
    true,
  );

  db.public.none(
    "UPDATE carts SET is_authorized = false WHERE cart_id = 'CRT-01'",
  );
  assert.equal(
    (await call("GET", "/shifts/current", rani)).body.cart.is_authorized,
    false,
  );
  assert.equal(
    (await call("GET", "/transactions/notifications", rani)).body
      .cart_authorized,
    false,
  );
  const sale403 = await call("POST", "/transactions", rani, sale());
  assert.equal(sale403.status, 403);
  assert.equal(sale403.body.error, "CART_BLOCKED");
  assert.equal((await call("POST", "/shifts/end", rani, {})).status, 200);

  db.public.none(
    "UPDATE carts SET is_authorized = true WHERE cart_id = 'CRT-01'",
  );
});
