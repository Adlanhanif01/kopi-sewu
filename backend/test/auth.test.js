// nanti makai buat non koneksi server buat test

/*
// Uji otomatis login + proteksi rute (DB in-memory via pg-mem, tanpa koneksi internet/DB asli)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { newDb } from 'pg-mem';
import bcrypt from 'bcryptjs';

process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.USE_MOCK_DATA = 'true';
process.env.NODE_ENV = 'test';

let server, base;

before(async () => {
  const { setPool } = await import('../src/db/pool.js');
  const { createApp } = await import('../src/app.js');
  const db = newDb();
  db.public.none(`CREATE TABLE users (
    user_id varchar(15) PRIMARY KEY, full_name varchar(80) NOT NULL, username varchar(40) UNIQUE NOT NULL,
    password_hash text NOT NULL, role varchar(15) NOT NULL, assigned_cart_id varchar(10),
    is_account_active boolean NOT NULL DEFAULT true)`);
  const h = await bcrypt.hash('rahasia123', 4);
  db.public.none(`INSERT INTO users VALUES
    ('U1','Admin Operasional','admin1','${h}','admin',NULL,true),
    ('U2','Rani','G01','${h}','staff','CRT-01',true),
    ('U3','Nonaktif','off1','${h}','staff','CRT-02',false)`);
  const { Pool } = db.adapters.createPg();
  setPool(new Pool());
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
});
after(() => server?.close());

const post = (p, body, token) => fetch(base + p, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
  body: JSON.stringify(body),
});

test('health publik', async () => {
  const r = await fetch(base + '/health');
  assert.equal(r.status, 200);
});

test('login berhasil mengembalikan token + profil tanpa password_hash', async () => {
  const r = await post('/auth/login', { username: 'admin1', password: 'rahasia123' });
  assert.equal(r.status, 200);
  const b = await r.json();
  assert.ok(b.token);
  assert.equal(b.user.role, 'admin');
  assert.equal('password_hash' in b.user, false);
});

test('login gagal: sandi salah & user tak ada -> 401 pesan sama', async () => {
  const a = await post('/auth/login', { username: 'admin1', password: 'salah' });
  const b = await post('/auth/login', { username: 'tidakada', password: 'x' });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal((await a.json()).message, (await b.json()).message);
});

test('login: input kosong -> 400 VALIDATION_ERROR', async () => {
  const r = await post('/auth/login', { username: '', password: '' });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'VALIDATION_ERROR');
});

test('login: akun nonaktif -> 403', async () => {
  const r = await post('/auth/login', { username: 'off1', password: 'rahasia123' });
  assert.equal(r.status, 403);
});

test('dashboard: tanpa token 401, staf 403, admin 200', async () => {
  const none = await fetch(base + '/dashboard/summary');
  assert.equal(none.status, 401);
  const staff = (await (await post('/auth/login', { username: 'G01', password: 'rahasia123' })).json()).token;
  const rs = await fetch(base + '/dashboard/summary', { headers: { Authorization: `Bearer ${staff}` } });
  assert.equal(rs.status, 403);
  const admin = (await (await post('/auth/login', { username: 'admin1', password: 'rahasia123' })).json()).token;
  const ra = await fetch(base + '/dashboard/summary', { headers: { Authorization: `Bearer ${admin}` } });
  assert.equal(ra.status, 200);
  assert.equal((await ra.json()).kpi.total_revenue_idr, 537951000);
});

test('token rusak -> 401 TOKEN_INVALID; /auth/me valid', async () => {
  const bad = await fetch(base + '/auth/me', { headers: { Authorization: 'Bearer xxx' } });
  assert.equal(bad.status, 401);
  const t = (await (await post('/auth/login', { username: 'G01', password: 'rahasia123' })).json()).token;
  const me = await fetch(base + '/auth/me', { headers: { Authorization: `Bearer ${t}` } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.assigned_cart_id, 'CRT-01');
});
*/
