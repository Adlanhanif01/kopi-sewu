// Uji tambah, edit, dan hapus menu admin. DB in-memory via pg-mem.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.USE_MOCK_DATA = "true";
process.env.NODE_ENV = "test";

let server, base, adminToken, staffToken, db;

before(async () => {
  const { setPool } = await import("../src/db/pool.js");
  const { createApp } = await import("../src/app.js");
  db = newDb();
  db.public.none(`
    CREATE TABLE carts (cart_id varchar(10) PRIMARY KEY, cart_name varchar(50) NOT NULL);
    CREATE TABLE users (
      user_id varchar(15) PRIMARY KEY, full_name varchar(80) NOT NULL, username varchar(40) UNIQUE NOT NULL,
      password_hash text NOT NULL, role varchar(15) NOT NULL, assigned_cart_id varchar(10) REFERENCES carts(cart_id),
      is_account_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE menu (
      menu_id varchar(10) PRIMARY KEY, category varchar(20) NOT NULL, menu_name varchar(60) NOT NULL UNIQUE,
      unit_type varchar(10) NOT NULL, price integer NOT NULL, hpp_asumsi integer NOT NULL,
      estimated_margin integer, image_filename varchar(100), image_gdrive_url text,
      is_available boolean NOT NULL DEFAULT true);
    CREATE TABLE transactions (menu_id varchar(10) NOT NULL);
    INSERT INTO menu (menu_id, category, menu_name, unit_type, price, hpp_asumsi) VALUES
      ('MNU-01','Kopi','Butterscotch','cup',18000,8500),
      ('MNU-13','Botolan','Botolan 1 Liter','botol',75000,36000);`);
  db.public
    .none(`INSERT INTO users (user_id, full_name, username, password_hash, role) VALUES
    ('ADM1','Admin','admin1','x','admin'), ('STF1','Rani','rani','x','staff');`);
  const { Pool } = db.adapters.createPg();
  setPool(new Pool());
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
  const sign = (user_id, role) =>
    jwt.sign(
      { user_id, role, assigned_cart_id: null },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "1h" },
    );
  adminToken = sign("ADM1", "admin");
  staffToken = sign("STF1", "staff");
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
const baru = {
  menu_name: "Es Kopi Aren",
  category: "Kopi",
  price: 18000,
  hpp_asumsi: 8000,
};

test("tambah menu: hanya admin", async () => {
  assert.equal((await call("POST", "/admin/menu", baru)).status, 401);
  assert.equal(
    (await call("POST", "/admin/menu", baru, staffToken)).status,
    403,
  );
});

test("tambah menu: ID otomatis berlanjut dan satuan mengikuti kategori", async () => {
  const r = await call("POST", "/admin/menu", baru, adminToken);
  assert.equal(r.status, 201);
  const { menu } = await r.json();
  assert.equal(menu.menu_id, "MNU-14");
  assert.equal(menu.unit_type, "cup");
  assert.equal(menu.is_available, true);

  const b = await call(
    "POST",
    "/admin/menu",
    {
      menu_name: "Botolan 500 ml",
      category: "Botolan",
      price: 40000,
      hpp_asumsi: 20000,
    },
    adminToken,
  );
  const { menu: m2 } = await b.json();
  assert.equal(m2.menu_id, "MNU-15");
  assert.equal(m2.unit_type, "botol");

  // muncul di katalog publik (dipakai kasir staf & halaman pelanggan)
  const { menu: list } = await (await fetch(`${base}/menu`)).json();
  assert.ok(list.some((x) => x.menu_name === "Es Kopi Aren"));
});

test("tambah menu: nama kembar (tanpa beda huruf besar) ditolak 409", async () => {
  const r = await call(
    "POST",
    "/admin/menu",
    { ...baru, menu_name: "butterscotch" },
    adminToken,
  );
  assert.equal(r.status, 409);
});

test("tambah menu: validasi", async () => {
  const bad = async (patch) =>
    (
      await call(
        "POST",
        "/admin/menu",
        { ...baru, menu_name: `Uji ${Math.random()}`.slice(0, 12), ...patch },
        adminToken,
      )
    ).status;
  assert.equal(await bad({ hpp_asumsi: 99000 }), 400); // modal > harga
  assert.equal(await bad({ price: 500 }), 400);
  assert.equal(await bad({ category: "Makanan" }), 400);
  assert.equal(await bad({ image_url: "http://tidak-aman" }), 400);
  assert.equal(await bad({ menu_name: "A" }), 400);
});

test("edit menu: detail, kategori, harga, HPP, dan foto diperbarui", async () => {
  const r = await call(
    "PATCH",
    "/admin/menu/MNU-01",
    {
      menu_name: "Butterscotch Edit",
      category: "Botolan",
      price: 22000,
      hpp_asumsi: 9000,
      image_url: "https://drive.google.com/file/d/photo-id/view",
    },
    adminToken,
  );
  assert.equal(r.status, 200);
  const { menu } = await r.json();
  assert.equal(menu.menu_name, "Butterscotch Edit");
  assert.equal(menu.category, "Botolan");
  assert.equal(menu.unit_type, "botol");
  assert.equal(menu.price, 22000);
  assert.equal(menu.hpp_asumsi, 9000);
  assert.equal(
    menu.image_url,
    "https://drive.google.com/thumbnail?id=photo-id&sz=w800",
  );

  const unavailable = await call(
    "PATCH",
    "/admin/menu/MNU-01",
    { is_available: false },
    adminToken,
  );
  assert.equal((await unavailable.json()).menu.is_available, false);
});

test("edit menu: nama duplikat dan HPP di atas harga ditolak", async () => {
  const duplicate = await call(
    "PATCH",
    "/admin/menu/MNU-01",
    { menu_name: "Botolan 1 Liter" },
    adminToken,
  );
  assert.equal(duplicate.status, 409);

  const invalidHpp = await call(
    "PATCH",
    "/admin/menu/MNU-01",
    { price: 1000, hpp_asumsi: 2000 },
    adminToken,
  );
  assert.equal(invalidHpp.status, 400);
});

test("hapus menu: hapus menu kosong dan tolak menu dengan riwayat", async () => {
  db.public.none("INSERT INTO transactions (menu_id) VALUES ('MNU-13')");
  const denied = await call(
    "DELETE",
    "/admin/menu/MNU-13",
    undefined,
    adminToken,
  );
  assert.equal(denied.status, 409);

  const removed = await call(
    "DELETE",
    "/admin/menu/MNU-01",
    undefined,
    adminToken,
  );
  assert.equal(removed.status, 200);
  assert.equal(
    (await call("DELETE", "/admin/menu/MNU-01", undefined, adminToken)).status,
    404,
  );
});
