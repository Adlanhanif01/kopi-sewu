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

test("akses: tanpa token 401, admin ditolak 403 di rute staf, menu bisa dibaca admin", async () => {
  assert.equal((await fetch(`${base}/transactions`)).status, 401);
  assert.equal((await call("GET", "/transactions", admin)).status, 403);
  assert.equal((await call("GET", "/shifts/current", admin)).status, 403);
  assert.equal((await call("GET", "/admin/spreadsheet", rani)).status, 403);
  assert.equal((await call("GET", "/menu", admin)).status, 200);
  const locations = await call("GET", "/locations", rani);
  assert.equal(locations.status, 200);
  assert.equal(locations.body.locations[0].latitude, 1.1);
});

test("tanpa shift aktif tidak bisa mencatat transaksi", async () => {
  at("2026-12-06 08:00:00");
  const r = await call("POST", "/transactions", rani, sale());
  assert.equal(r.status, 409);
  assert.equal(r.body.error, "NO_ACTIVE_SHIFT");
});

test("alur penuh: mulai shift, catat, ubah, hapus (audit), lalu selesai shift mengunci", async () => {
  at("2026-12-06 08:00:00");
  const s = await call("POST", "/shifts/start", rani, {
    cup_dibawa: 50,
  });
  assert.equal(s.status, 201);
  assert.equal(s.body.shift.shift_id, "SHF-20261206-0001");
  assert.equal(
    (
      await call("POST", "/shifts/start", rani, {
        cup_dibawa: 50,
      })
    ).body.error,
    "SHIFT_ALREADY_ACTIVE",
  );

  at("2026-12-06 09:00:00");
  assert.equal(
    (
      await call(
        "POST",
        "/transactions",
        rani,
        sale({ payment_method: undefined }),
      )
    ).status,
    400,
  );
  const c = await call(
    "POST",
    "/transactions",
    rani,
    sale({ items: [item(2), item(1, "MNU-03")] }),
  );
  assert.equal(c.status, 201);
  assert.deepEqual(c.body.transaction_ids, ["TRX-000001", "TRX-000002"]);
  assert.equal(c.body.total_price, 45000);
  assert.deepEqual(
    db.public
      .many(
        "SELECT transaction_id, version, synced_version FROM transaction_spreadsheet_sync ORDER BY transaction_id",
      )
      .map((row) => [
        row.transaction_id,
        Number(row.version),
        Number(row.synced_version),
      ]),
    [
      ["TRX-000001", 1, 0],
      ["TRX-000002", 1, 0],
    ],
  );
  const spreadsheet = await call("GET", "/admin/spreadsheet", admin);
  assert.equal(spreadsheet.status, 200);
  assert.equal(spreadsheet.body.pending_count, 2);
  assert.equal(typeof spreadsheet.body.sync_enabled, "boolean");

  let day = (await call("GET", "/transactions", rani)).body;
  assert.equal(day.rows.length, 2);
  assert.ok(day.rows.every((r) => r.editable));
  assert.equal((await call("GET", "/transactions", budi)).body.rows.length, 0);

  assert.equal(
    (await call("DELETE", "/transactions/TRX-000002", rani)).status,
    404,
  );
  const why = { reason: "salah input menu" };
  assert.equal(
    (await call("POST", "/transactions/TRX-000002/void", budi, why)).status,
    404,
  );
  assert.equal(
    (await call("POST", "/transactions/TRX-000002/void", rani, why)).status,
    201,
  );
  const list = (await call("GET", "/admin/void-requests", admin)).body.rows;
  assert.equal(
    (
      await call("POST", `/admin/void-requests/${list[0].request_id}`, admin, {
        approve: true,
      })
    ).status,
    200,
  );
  assert.equal((await call("GET", "/transactions", rani)).body.rows.length, 1);

  const en = await call("POST", "/shifts/end", rani, {
    setoran_tunai_fisik: 30000,
    mutasi_qris_aktual: 0,
  });
  assert.equal(en.status, 200);
  assert.equal(en.body.reconciliation.status, "cocok");

  const locked = await call("POST", "/transactions/TRX-000001/void", rani, why);
  assert.equal(locked.status, 403);
  assert.equal(locked.body.error, "TX_LOCKED");
  day = (await call("GET", "/transactions", rani)).body;
  assert.equal(day.rows[0].lock_reason, "SHIFT_ENDED");
});

test("stok terkunci: sisa dihitung server, tidak bisa dipalsukan atau dilampaui", async () => {
  at("2026-12-06 10:00:00");
  await call("POST", "/shifts/start", rani, { cup_dibawa: 5 });
  const c = await call(
    "POST",
    "/transactions",
    rani,
    sale({ items: [item(4)] }),
  );
  assert.equal(c.status, 201);
  const over = await call(
    "POST",
    "/transactions",
    rani,
    sale({ items: [item(2)] }),
  );
  assert.equal(over.body.error, "STOCK_EXCEEDED");
  const cur = await call("GET", "/shifts/current", rani);
  assert.equal(cur.body.shift.stok.cup_sisa, 1);
  const end = await call("POST", "/shifts/end", rani, {
    cup_sisa: 5,
    botol_sisa: 3,
  });
  assert.equal(end.status, 200);
  assert.equal(end.body.shift.cup_sisa, 1);
  assert.equal(end.body.shift.botol_sisa, 0);
});

test("jam closing: tepat 22:00 semua perubahan ditolak walau shift belum ditutup", async () => {
  at("2026-12-06 13:00:00");
  assert.equal(
    (
      await call("POST", "/shifts/start", rani, {
        cup_dibawa: 30,
      })
    ).status,
    201,
  );
  const c = await call("POST", "/transactions", rani, sale());
  at("2026-12-06 22:00:00");
  const r = await call(
    "POST",
    `/transactions/${c.body.transaction_id}/void`,
    rani,
    { reason: "salah input" },
  );
  assert.equal(r.status, 403);
  assert.match(r.body.message, /jam closing/);
  assert.equal(
    (await call("POST", "/transactions", rani, sale())).body.error,
    "DAY_CLOSED",
  );
  // menutup shift setelah closing tetap diizinkan
  assert.equal(
    (await call("POST", "/shifts/end", rani, { cup_sisa: 10 })).status,
    200,
  );
});

test("hari berikutnya: transaksi kemarin hanya-baca; shift yang lupa ditutup otomatis selesai", async () => {
  at("2026-12-06 14:00:00");
  // sudah ada shift selesai; mulai shift baru lalu 'lupa' menutup
  // (closing 22:00 sudah lewat untuk skenario sebelumnya, jadi pakai gerobak lain)
  assert.equal(
    (
      await call("POST", "/shifts/start", budi, {
        cup_dibawa: 40,
      })
    ).status,
    201,
  );
  const c = await call("POST", "/transactions", budi, sale());
  at("2026-12-07 08:00:00");
  const cur = await call("GET", "/shifts/current", budi);
  assert.equal(cur.body.shift, null);
  const r = await call(
    "POST",
    `/transactions/${c.body.transaction_id}/void`,
    budi,
    { reason: "salah input" },
  );
  assert.equal(r.status, 403);
  const old = (await call("GET", "/transactions?date=2026-12-06", budi)).body;
  assert.equal(old.rows[0].lock_reason, "PAST_DAY");
  assert.equal(old.shifts[0].cup_sisa, null); // ditutup otomatis, BUKAN diisi 0
  assert.equal(
    (await call("GET", "/transactions?date=bukan-tanggal", budi)).status,
    400,
  );
});

test("outlet memakai lokasi dasar, tidak dapat pindah titik atau mengirim GPS", async () => {
  at("2026-12-08 08:00:00");
  const started = await call("POST", "/shifts/start", budi, {
    cup_dibawa: 20,
    mode_operasi: "keliling",
  });
  assert.equal(started.status, 201);
  assert.equal(started.body.shift.location_id, "LOC-01");
  assert.equal(started.body.shift.mode_operasi, "tetap");

  const current = await call("GET", "/shifts/current", budi);
  assert.equal(current.body.cart.unit_type, "outlet_tetap");
  assert.equal(current.body.cart.home_location_name, "Outlet");

  const move = await call("PATCH", "/shifts/location", budi, {
    shift_id: started.body.shift.shift_id,
    location_id: "LOC-02",
  });
  assert.equal(move.status, 404);

  const gps = await call("POST", "/shifts/location", budi, {
    latitude: 1.1,
    longitude: 103.9,
    accuracy: 10,
  });
  assert.equal(gps.status, 409);
  assert.equal(gps.body.error, "LOCATION_FIXED");

  const tx = await call(
    "POST",
    "/transactions",
    budi,
    sale({ location_id: "LOC-02" }),
  );
  assert.equal(tx.status, 201);
  const day = await call("GET", "/transactions", budi);
  assert.equal(day.body.rows[0].location_id, "LOC-01");

  assert.equal(
    (await call("POST", "/shifts/end", budi, { cup_sisa: 18 })).status,
    200,
  );
});

test("GPS mengizinkan shift tanpa lokasi dasar; izin dicabut di tengah shift menyembunyikan gerobak dari peta", async () => {
  at("2026-12-09 08:00:00");
  db.public.none(
    "UPDATE carts SET home_location_id = NULL WHERE cart_id = 'CRT-01'",
  );
  const hidden = await call(
    "PATCH",
    "/admin/carts/CRT-01/authorization",
    admin,
    { allowed: false },
  );
  assert.equal(hidden.status, 200);
  // Izin dicabut = shift baru ditolak (lihat tes "izin gerobak dicabut admin"); aktifkan lagi untuk memulai.
  assert.equal(
    (
      await call("PATCH", "/admin/carts/CRT-01/authorization", admin, {
        allowed: true,
      })
    ).status,
    200,
  );

  const started = await call("POST", "/shifts/start", rani, {
    cup_dibawa: 20,
    location_id: "LOC-02",
    latitude: 1.1,
    longitude: 103.9,
  });
  assert.equal(started.status, 201);
  assert.equal(started.body.shift.location_id, "LOC-01");
  assert.equal(hidden.body.cart.is_active, false);
  const hiddenWhileActive = await call(
    "PATCH",
    "/admin/carts/CRT-01/authorization",
    admin,
    { allowed: false },
  );
  assert.equal(hiddenWhileActive.body.cart.is_active, true);

  // Simulasikan flag yang pernah dimatikan versi lama saat izin peta dicabut.
  db.public.none(
    "UPDATE carts SET is_active = FALSE, current_latitude = NULL, current_longitude = NULL WHERE cart_id = 'CRT-01'",
  );
  const gps = await call("POST", "/shifts/location", rani, {
    latitude: 1.1,
    longitude: 103.9,
    accuracy: 10,
  });
  assert.equal(gps.status, 200);
  assert.equal(gps.body.accepted, true);
  const savedLocation = db.public.one(
    "SELECT current_latitude, current_longitude FROM carts WHERE cart_id = 'CRT-01'",
  );
  assert.equal(Number(savedLocation.current_latitude), 1.1);
  assert.equal(Number(savedLocation.current_longitude), 103.9);
  const hiddenMap = await call("GET", "/carts/active");
  assert.ok(
    ![...hiddenMap.body.carts, ...hiddenMap.body.closed].some(
      (cart) => cart.cart_id === "CRT-01",
    ),
  );
  const shownAgain = await call(
    "PATCH",
    "/admin/carts/CRT-01/authorization",
    admin,
    { allowed: true },
  );
  assert.equal(shownAgain.body.cart.is_authorized, true);
  assert.equal(shownAgain.body.cart.is_active, false);
  const restoredLocation = db.public.one(
    "SELECT current_latitude, current_longitude FROM carts WHERE cart_id = 'CRT-01'",
  );
  assert.equal(Number(restoredLocation.current_latitude), 1.1);
  assert.equal(Number(restoredLocation.current_longitude), 103.9);
  const publicMap = await call("GET", "/carts/active");
  const restoredCart = publicMap.body.carts.find(
    (cart) => cart.cart_id === "CRT-01",
  );
  assert.ok(restoredCart, JSON.stringify(publicMap.body));
  assert.deepEqual(
    [
      restoredCart.status,
      restoredCart.position_source,
      restoredCart.lat,
      restoredCart.lng,
    ],
    ["aktif", "gps", 1.1, 103.9],
  );
  assert.ok((await call("GET", "/shifts/current", rani)).body.shift);
  assert.equal(
    (await call("POST", "/shifts/end", rani, { cup_sisa: 20 })).status,
    200,
  );
});
