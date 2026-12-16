// Uji otomatis kelola staf (DB in-memory via pg-mem, tanpa koneksi internet/DB asli)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";
import bcrypt from "bcryptjs";

process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.USE_MOCK_DATA = "true";
process.env.NODE_ENV = "test";

let server, base, adminToken, staffToken;

before(async () => {
  const { setPool } = await import("../src/db/pool.js");
  const { createApp } = await import("../src/app.js");
  const db = newDb();
  db.public.none(`
    CREATE TABLE carts (cart_id varchar(10) PRIMARY KEY, cart_name varchar(50) NOT NULL);
    CREATE TABLE users (
      user_id varchar(15) PRIMARY KEY, full_name varchar(80) NOT NULL, username varchar(40) UNIQUE NOT NULL,
      password_hash text NOT NULL, role varchar(15) NOT NULL, assigned_cart_id varchar(10) REFERENCES carts(cart_id),
      is_account_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE shifts (shift_id varchar(20) PRIMARY KEY, staff_user_id varchar(15) REFERENCES users(user_id));
    CREATE TABLE transactions (transaction_id varchar(15) PRIMARY KEY, staff_user_id varchar(15) REFERENCES users(user_id));
    INSERT INTO carts VALUES ('CRT-00','Outlet'), ('CRT-01','Gerobak Sewu 01');`);
  const h = await bcrypt.hash("rahasia123", 4);
  db.public
    .none(`INSERT INTO users (user_id, full_name, username, password_hash, role, assigned_cart_id) VALUES
    ('ADM1','Admin','admin1','${h}','admin',NULL),
    ('STF1','Rani','rani','${h}','staff','CRT-01'),
    ('STF2','Punya Riwayat','lama','${h}','staff','CRT-01');
    INSERT INTO shifts VALUES ('SHF-1','STF2');`);
  const { Pool } = db.adapters.createPg();
  setPool(new Pool());
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
  const login = async (u) =>
    (
      await (
        await post("/auth/login", { username: u, password: "rahasia123" })
      ).json()
    ).token;
  adminToken = await login("admin1");
  staffToken = await login("rani");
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
const post = (p, body, token) => call("POST", p, body, token);
const valid = {
  full_name: "Budi Santoso",
  username: "budi.s",
  password: "sandi-aman-1",
  assigned_cart_id: "CRT-01",
};

test("tanpa token 401, staf 403, admin 200", async () => {
  assert.equal((await call("GET", "/admin/staff")).status, 401);
  assert.equal(
    (await call("GET", "/admin/staff", null, staffToken)).status,
    403,
  );
  const r = await call("GET", "/admin/staff", null, adminToken);
  assert.equal(r.status, 200);
  const { staff } = await r.json();
  assert.ok(staff.every((s) => !("password_hash" in s)));
  assert.ok(
    !staff.some((s) => s.user_id === "ADM1"),
    "admin tidak boleh ikut daftar staf",
  );
  const { carts } = await (
    await call("GET", "/admin/staff", null, adminToken)
  ).json();
  assert.deepEqual(
    carts.map((c) => c.cart_id),
    ["CRT-00", "CRT-01"],
    "daftar gerobak datang dari DB",
  );
});

test("daftarkan staf baru: 201, tanpa password_hash, dan bisa login", async () => {
  const r = await post("/admin/staff", valid, adminToken);
  assert.equal(r.status, 201);
  const { staff } = await r.json();
  assert.equal(staff.username, "budi.s");
  assert.equal(staff.cart_name, "Gerobak Sewu 01");
  assert.match(staff.user_id, /^STF-\d{3}$/, "ID harus berformat STF-001");
  assert.equal("password_hash" in staff, false);
  const login = await post("/auth/login", {
    username: "budi.s",
    password: "sandi-aman-1",
  });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).user.role, "staff");
});

test("ID berurutan: staf berikutnya mendapat nomor STF berikutnya", async () => {
  const a = await (
    await post("/admin/staff", { ...valid, username: "urut.a" }, adminToken)
  ).json();
  const b = await (
    await post("/admin/staff", { ...valid, username: "urut.b" }, adminToken)
  ).json();
  const n = (x) => parseInt(x.staff.user_id.slice(4), 10);
  assert.equal(n(b), n(a) + 1);
});

test("username kembar -> 409", async () => {
  const r = await post("/admin/staff", valid, adminToken);
  assert.equal(r.status, 409);
});

test("validasi: sandi pendek, username aneh, nama kosong, gerobak tak ada, staf tak boleh mendaftar", async () => {
  const bad = [
    { ...valid, username: "x1", password: "pendek" },
    { ...valid, username: "ada spasi" },
    { ...valid, username: "ok.user", full_name: "  " },
    { ...valid, username: "ok.user2", assigned_cart_id: "CRT-99" },
  ];
  for (const b of bad) {
    const r = await post("/admin/staff", b, adminToken);
    assert.equal(r.status, 400, JSON.stringify(b));
    assert.equal((await r.json()).error, "VALIDATION_ERROR");
  }
  assert.equal((await post("/admin/staff", valid, staffToken)).status, 403);
});

test("hapus staf tanpa riwayat -> terhapus permanen dan tidak bisa login", async () => {
  const created = await (
    await post("/admin/staff", { ...valid, username: "sementara" }, adminToken)
  ).json();
  const r = await call(
    "DELETE",
    `/admin/staff/${created.staff.user_id}`,
    null,
    adminToken,
  );
  assert.equal(r.status, 200);
  assert.equal((await r.json()).mode, "deleted");
  assert.equal(
    (
      await post("/auth/login", {
        username: "sementara",
        password: "sandi-aman-1",
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await call(
        "DELETE",
        `/admin/staff/${created.staff.user_id}`,
        null,
        adminToken,
      )
    ).status,
    404,
  );
});

test("hapus staf yang punya riwayat shift -> dinonaktifkan, hilang dari daftar, login ditolak", async () => {
  const r = await call("DELETE", "/admin/staff/STF2", null, adminToken);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).mode, "deactivated");
  const list = await (
    await call("GET", "/admin/staff", null, adminToken)
  ).json();
  assert.ok(!list.staff.some((s) => s.user_id === "STF2"));
  assert.equal(
    (await post("/auth/login", { username: "lama", password: "rahasia123" }))
      .status,
    403,
  );
});

test("akun admin tidak bisa dihapus lewat rute staf; staf tidak boleh menghapus", async () => {
  assert.equal(
    (await call("DELETE", "/admin/staff/ADM1", null, adminToken)).status,
    404,
  );
  assert.equal(
    (await call("DELETE", "/admin/staff/STF1", null, staffToken)).status,
    403,
  );
});
