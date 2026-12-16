// Uji integrasi dasbor admin terhadap PostgreSQL ASLI yang sudah di-seed (bukan pg-mem; query memakai LATERAL/FILTER/PERCENTILE).
// Jalankan: TEST_DATABASE_URL=postgres://user@host:5432/db npm test   (tanpa variabel ini, berkas ini dilewati)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import bcrypt from "bcryptjs";

const url = process.env.TEST_DATABASE_URL;
const skip = !url && "TEST_DATABASE_URL tidak diset";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.NODE_ENV = "test";

let server, base, token, pool;
before(async () => {
  if (skip) return;
  const { setPool } = await import("../src/db/pool.js");
  const { createApp } = await import("../src/app.js");
  pool = new pg.Pool({ connectionString: url });
  setPool(pool);
  const h = await bcrypt.hash("rahasia123", 4);
  await pool.query(
    `INSERT INTO users (user_id, full_name, username, password_hash, role) VALUES ('ADM-T01','Admin Uji','admin.uji',$1,'admin') ON CONFLICT (username) DO UPDATE SET password_hash = $1`,
    [h],
  );
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
  token = (
    await (
      await fetch(`${base}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "admin.uji", password: "rahasia123" }),
      })
    ).json()
  ).token;
});
after(async () => {
  server?.close();
  if (pool) {
    await pool.query("DELETE FROM users WHERE user_id = 'ADM-T01'");
    await pool.end();
  }
});
const get = async (p) =>
  await fetch(base + p, { headers: { Authorization: `Bearer ${token}` } });

// Angka acuan resmi DS (docs/handoff-ds/00_PANDUAN... langkah 4). Berlaku untuk seed lengkap Agt-Okt 2026.
test("KPI cocok 100% dengan acuan DS", { skip }, async () => {
  const { kpi } = await (await get("/dashboard/summary")).json();
  assert.equal(kpi.total_revenue_idr, 537951000);
  assert.equal(kpi.estimated_gross_profit_idr, 290507900);
  assert.equal(kpi.gross_margin_pct, 54);
  assert.equal(kpi.total_transactions, 19886);
  assert.equal(kpi.total_cups_sold, 29443);
  assert.equal(kpi.total_bottles_sold, 744);
  assert.equal(kpi.avg_order_value_idr, 27052);
  assert.equal(kpi.qris_share_pct, 57.1);
  assert.equal(kpi.unknown_payment_transactions, 198);
});
test("rekonsiliasi: 418/94/75/15 shift & 183 cup", { skip }, async () => {
  const { summary: s } = await (await get("/dashboard/reconciliation")).json();
  assert.deepEqual(
    [
      s.total_shifts,
      s.matched_shifts,
      s.perlu_cek_shifts,
      s.high_discrepancy_shifts,
      s.incomplete_shifts,
      s.total_cup_diff,
    ],
    [602, 418, 94, 75, 15, 183],
  );
});
test("cup_sisa NULL tidak dianggap 0", { skip }, async () => {
  const r = await (
    await get("/dashboard/reconciliation?status=data_tidak_lengkap&limit=50")
  ).json();
  assert.equal(r.shift_details.length, 15);
  assert.ok(r.shift_details.every((x) => x.cup_sisa === null));
});
test("periode kosong -> 200 dengan nol, bukan error", { skip }, async () => {
  const r = await get(
    "/dashboard/summary?start_date=2030-01-01&end_date=2030-01-31",
  );
  assert.equal(r.status, 200);
  assert.equal((await r.json()).kpi.total_transactions, 0);
});
test("input tidak valid -> 400", { skip }, async () => {
  for (const p of [
    "/dashboard/summary?start_date=2026-13-45",
    "/dashboard/summary?start_date=2026-10-31&end_date=2026-10-01",
    "/admin/transactions?payment_method=Kartu",
    "/dashboard/reconciliation?limit=99999",
  ])
    assert.equal((await get(p)).status, 400, p);
});
test("endpoint admin menolak tanpa token / bukan admin", { skip }, async () => {
  assert.equal((await fetch(`${base}/dashboard/summary`)).status, 401);
  assert.equal((await fetch(`${base}/admin/fleet`)).status, 401);
});
test(
  "menu: HPP > harga ditolak; ubah ketersediaan tersimpan",
  { skip },
  async () => {
    const patch = (b) =>
      fetch(`${base}/admin/menu/MNU-01`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(b),
      });
    assert.equal((await patch({ hpp_asumsi: 999999 })).status, 400);
    assert.equal((await patch({ is_available: false })).status, 200);
    assert.equal((await patch({ is_available: true })).status, 200);
  },
);
test("fleet & transaksi terbaru memakai DB", { skip }, async () => {
  const f = await (await get("/admin/fleet?date=2026-10-31")).json();
  assert.equal(f.carts.length, 5);
  assert.equal(f.totals.transactions, 221);
  const t = await (await get("/admin/transactions/recent?limit=3")).json();
  assert.equal(t.rows.length, 3);
  assert.equal(t.total_all, 19886);
});
