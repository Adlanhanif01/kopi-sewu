// Uji otomatis kelola gerobak admin: tambah, ubah, hapus (DB in-memory via pg-mem)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.USE_MOCK_DATA = "true";
process.env.NODE_ENV = "test";

let server, base, adminToken, staffToken;

before(async () => {
  const { setPool } = await import("../src/db/pool.js");
  const { createApp } = await import("../src/app.js");
  const db = newDb();
  db.public.none(`
    CREATE TABLE locations (location_id varchar(10) PRIMARY KEY, location_name varchar(80) NOT NULL, area varchar(60) NOT NULL);
    CREATE TABLE carts (
      cart_id varchar(10) PRIMARY KEY, cart_name varchar(50) NOT NULL, unit_type varchar(25) NOT NULL,
      default_mode varchar(15) NOT NULL, staff_alias varchar(30) NOT NULL,
      home_location_id varchar(10) NOT NULL REFERENCES locations(location_id),
      cup_capacity integer NOT NULL, source_status varchar(30) NOT NULL DEFAULT 'x',
      is_authorized boolean NOT NULL DEFAULT true, is_active boolean NOT NULL DEFAULT false);
    CREATE TABLE users (
      user_id varchar(15) PRIMARY KEY, full_name varchar(80) NOT NULL, username varchar(40) UNIQUE NOT NULL,
      password_hash text NOT NULL, role varchar(15) NOT NULL, assigned_cart_id varchar(10) REFERENCES carts(cart_id) ON DELETE SET NULL,
      is_account_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE shifts (shift_id varchar(20) PRIMARY KEY, cart_id varchar(10) NOT NULL REFERENCES carts(cart_id));
    CREATE TABLE transactions (transaction_id varchar(15) PRIMARY KEY, cart_id varchar(10) NOT NULL REFERENCES carts(cart_id));
    INSERT INTO locations VALUES ('LOC-01','Outlet Tiban','Tiban'), ('LOC-02','Tiban Centre','Tiban');
    INSERT INTO carts (cart_id,cart_name,unit_type,default_mode,staff_alias,home_location_id,cup_capacity) VALUES
      ('CRT-00','Outlet Kopi Sewu','outlet_tetap','tetap','Staf Outlet','LOC-01',120),
      ('CRT-01','Gerobak Sewu 01','gerobak_keliling','mangkal','Rider A','LOC-02',80),
      ('CRT-02','Gerobak Sewu 02','gerobak_keliling','keliling','Rider B','LOC-02',75);`);
  db.public
    .none(`INSERT INTO users (user_id, full_name, username, password_hash, role, assigned_cart_id) VALUES
    ('ADM1','Admin','admin1','x','admin',NULL),
    ('STF1','Rani','rani','x','staff','CRT-00');
    INSERT INTO shifts VALUES ('SHF-1','CRT-01');`);
  const { Pool } = db.adapters.createPg();
  setPool(new Pool());
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
  // Token dibuat langsung (tes login bergantung pada fungsi to_jsonb yang tidak ada di pg-mem).
  const sign = (user_id, role, cart) =>
    jwt.sign(
      { user_id, role, assigned_cart_id: cart },
      process.env.JWT_SECRET,
      {
        algorithm: "HS256",
        expiresIn: "1h",
      },
    );
  adminToken = sign("ADM1", "admin", null);
  staffToken = sign("STF1", "staff", "CRT-00");
});
after(() => server?.close());

const call = (method, p, body, token) =>
  fetch(base + p, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
const valid = {
  cart_name: "Gerobak Sewu 05",
  default_mode: "keliling",
  home_location_id: "LOC-02",
  cup_capacity: 90,
  staff_alias: "Rider E",
};

test("hanya admin: tanpa token 401, staf 403", async () => {
  assert.equal((await call("POST", "/admin/carts", valid)).status, 401);
  assert.equal(
    (await call("POST", "/admin/carts", valid, staffToken)).status,
    403,
  );
});

test("tambah gerobak: 201, ID lanjut CRT-03, tipe unit mengikuti mode", async () => {
  const r = await call("POST", "/admin/carts", valid, adminToken);
  assert.equal(r.status, 201);
  const { cart } = await r.json();
  assert.equal(cart.cart_id, "CRT-03");
  assert.equal(cart.unit_type, "gerobak_keliling");
  assert.equal(cart.cup_capacity, 90);
  assert.equal(cart.is_authorized, true);
  assert.equal(cart.home_location_name, "Tiban Centre");
  const next = await (
    await call(
      "POST",
      "/admin/carts",
      { ...valid, cart_name: "Gerobak Sewu 06", staff_alias: "" },
      adminToken,
    )
  ).json();
  assert.equal(next.cart.cart_id, "CRT-04");
  assert.equal(next.cart.staff_alias, "Belum ditentukan");
});

test("validasi: nama kosong, kapasitas 0, lokasi asing, nama kembar", async () => {
  const bad = async (patch, code, re) => {
    const r = await call(
      "POST",
      "/admin/carts",
      { ...valid, cart_name: "Uji " + Math.random(), ...patch },
      adminToken,
    );
    assert.equal(r.status, code);
    if (re) assert.match((await r.json()).message, re);
  };
  await bad({ cart_name: "  " }, 400, /Nama gerobak wajib/);
  await bad({ cup_capacity: 0 }, 400, /minimal 1/);
  await bad({ cup_capacity: "abc" }, 400, /angka/);
  await bad({ default_mode: "terbang" }, 400, /Mode/);
  await bad({ home_location_id: "LOC-99" }, 400, /Lokasi basis/);
  const dup = await call(
    "POST",
    "/admin/carts",
    { ...valid, cart_name: "gerobak sewu 01" },
    adminToken,
  );
  assert.equal(dup.status, 409);
});

test("ubah gerobak: sebagian field, mode memperbarui unit_type, 404 bila tak ada", async () => {
  const r = await call(
    "PATCH",
    "/admin/carts/CRT-02",
    { cart_name: "Gerobak Kampus", cup_capacity: 100, default_mode: "mangkal" },
    adminToken,
  );
  assert.equal(r.status, 200);
  const { cart } = await r.json();
  assert.equal(cart.cart_name, "Gerobak Kampus");
  assert.equal(cart.cup_capacity, 100);
  assert.equal(cart.default_mode, "mangkal");
  assert.equal(
    (await call("PATCH", "/admin/carts/CRT-02", {}, adminToken)).status,
    400,
  );
  assert.equal(
    (await call("PATCH", "/admin/carts/NOPE", { cup_capacity: 5 }, adminToken))
      .status,
    404,
  );
  // nama sendiri boleh dipakai ulang, nama gerobak lain tidak
  assert.equal(
    (
      await call(
        "PATCH",
        "/admin/carts/CRT-02",
        { cart_name: "Gerobak Kampus" },
        adminToken,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await call(
        "PATCH",
        "/admin/carts/CRT-02",
        { cart_name: "Gerobak Sewu 01" },
        adminToken,
      )
    ).status,
    409,
  );
  const outlet = await (
    await call(
      "PATCH",
      "/admin/carts/CRT-00",
      { default_mode: "keliling" },
      adminToken,
    )
  ).json();
  assert.equal(outlet.cart.unit_type, "gerobak_keliling");
});

test("hapus: ditolak bila ada staf, ditolak bila punya riwayat, sukses bila bersih", async () => {
  const withStaff = await call(
    "DELETE",
    "/admin/carts/CRT-00",
    null,
    adminToken,
  );
  assert.equal(withStaff.status, 409);
  assert.match((await withStaff.json()).message, /Rani/);
  const withHistory = await call(
    "DELETE",
    "/admin/carts/CRT-01",
    null,
    adminToken,
  );
  assert.equal(withHistory.status, 409);
  assert.match((await withHistory.json()).message, /riwayat penjualan/);
  const ok = await call("DELETE", "/admin/carts/CRT-04", null, adminToken);
  assert.equal(ok.status, 200);
  assert.equal(
    (await call("DELETE", "/admin/carts/CRT-04", null, adminToken)).status,
    404,
  );
});
