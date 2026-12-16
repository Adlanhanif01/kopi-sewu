// Uji otomatis POST /api/v1/ai/chat (Express -> FastAPI Tim AE palsu + pg-mem, tanpa internet/DB asli)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { newDb } from "pg-mem";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.USE_MOCK_DATA = "true";
process.env.NODE_ENV = "test";

let server, base, ae, db, adminToken, otherAdminToken, staffToken;
let aeMode = "ok"; // ok | error | garbage | slow
let lastAeBody = null;

before(async () => {
  const { setPool } = await import("../src/db/pool.js");
  const { createApp } = await import("../src/app.js");
  const { env } = await import("../src/config/env.js");

  // FastAPI palsu
  ae = http
    .createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        lastAeBody = raw ? JSON.parse(raw) : null;
        if (aeMode === "error") {
          res.statusCode = 500;
          return res.end("boom");
        }
        if (aeMode === "garbage") {
          res.setHeader("Content-Type", "application/json");
          return res.end('{"foo":1}');
        }
        if (aeMode === "slow") return; // sengaja menggantung -> timeout
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            intent: "tanya_penjualan_dan_menu",
            confidence: 0.94,
            is_out_of_context: false,
            answer: "Total omzet Rp 537.951.000.",
            sources_used: ["RAG-01", "RAG-06"],
            fact_blocks_used: ["facts_omzet_penjualan"],
            fallback_used: aeMode === "flagged",
            rahasia: "tidak boleh lolos",
            ...(aeMode === "chart" && {
              chart_data: {
                type: "bar",
                title: "Omzet",
                labels: ["Agustus", "Oktober"],
                datasets: [{ label: "Omzet", data: [173071000, 183802000] }],
              },
            }),
          }),
        );
      });
    })
    .listen(0);
  env.aiServiceUrl = `http://localhost:${ae.address().port}`;
  env.aiTimeoutMs = 400;

  db = newDb();
  db.public.none(`
    CREATE TABLE carts (cart_id varchar(10) PRIMARY KEY, cart_name varchar(50) NOT NULL);
    CREATE TABLE users (
      user_id varchar(15) PRIMARY KEY, full_name varchar(80) NOT NULL, username varchar(40) UNIQUE NOT NULL,
      password_hash text NOT NULL, role varchar(15) NOT NULL, assigned_cart_id varchar(10) REFERENCES carts(cart_id),
      is_account_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE ai_chat_logs (
      chat_id serial PRIMARY KEY, user_id varchar(15) REFERENCES users(user_id), session_id varchar(50) NOT NULL,
      user_question text NOT NULL, predicted_intent varchar(40), intent_confidence numeric,
      is_out_of_context boolean NOT NULL DEFAULT false, ai_response text NOT NULL,
      fallback_used boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
    INSERT INTO carts VALUES ('CRT-01','Gerobak Sewu 01');`);
  const h = await bcrypt.hash("rahasia123", 4);
  db.public
    .none(`INSERT INTO users (user_id, full_name, username, password_hash, role, assigned_cart_id) VALUES
    ('ADM1','Admin','admin1','${h}','admin',NULL),
    ('ADM2','Admin Dua','admin2','${h}','admin',NULL),
    ('STF1','Rani','rani','${h}','staff','CRT-01');`);
  const { Pool } = db.adapters.createPg();
  setPool(new Pool());
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api/v1`;
  adminToken = jwt.sign(
    { user_id: "ADM1", role: "admin", assigned_cart_id: null },
    process.env.JWT_SECRET,
  );
  otherAdminToken = jwt.sign(
    { user_id: "ADM2", role: "admin", assigned_cart_id: null },
    process.env.JWT_SECRET,
  );
  staffToken = jwt.sign(
    { user_id: "STF1", role: "staff", assigned_cart_id: "CRT-01" },
    process.env.JWT_SECRET,
  );
});
after(() => {
  server?.close();
  ae?.close();
});

const call = (method, p, body, token) =>
  fetch(base + p, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
const chat = (body, token = adminToken) =>
  call("POST", "/ai/chat", body, token);
const logs = () =>
  db.public.many("SELECT * FROM ai_chat_logs ORDER BY chat_id");

test("tanpa token 401, staf 403", async () => {
  assert.equal(
    (await chat({ session_id: "s", question: "q" }, null)).status,
    401,
  );
  assert.equal(
    (await chat({ session_id: "s", question: "q" }, staffToken)).status,
    403,
  );
});

test("validasi: question/session_id kosong -> 400", async () => {
  assert.equal((await chat({ session_id: "s", question: "  " })).status, 400);
  assert.equal((await chat({ question: "halo" })).status, 400);
  assert.equal(
    (await chat({ session_id: "x".repeat(51), question: "halo" })).status,
    400,
  );
});

test("sukses: session_id & question diteruskan tanpa history awal, respons difilter, log tersimpan", async () => {
  aeMode = "ok";
  const r = await chat({
    session_id: "sess-001",
    question: "Berapa omzet?",
    date_range: { start: "2026-08-01", end: "2026-10-31" },
  });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(
    lastAeBody,
    { session_id: "sess-001", question: "Berapa omzet?" },
    "date_range dan history kosong tidak boleh diteruskan",
  );
  assert.equal(j.intent, "tanya_penjualan_dan_menu");
  assert.deepEqual(j.sources_used, ["RAG-01", "RAG-06"]);
  assert.equal(j.fallback_used, false);
  assert.ok(!("rahasia" in j), "field tak dikenal tidak boleh lolos");
  const row = (await logs()).at(-1);
  assert.equal(row.user_id, "ADM1");
  assert.equal(row.predicted_intent, "tanya_penjualan_dan_menu");
  assert.equal(Number(row.intent_confidence), 0.94);
  assert.equal(row.fallback_used, false);
});

test("history berisi maksimal tiga giliran sebelumnya dan berurutan dari lama ke baru", async () => {
  for (let turn = 1; turn <= 4; turn++) {
    aeMode = turn === 2 ? "flagged" : "ok";
    const r = await chat({
      session_id: "sess-memory",
      question: `Pertanyaan ${turn}`,
    });
    assert.equal(r.status, 200);
  }

  aeMode = "ok";
  await chat({ session_id: "sess-memory", question: "Pertanyaan 5" });
  assert.equal((await logs()).find((row) => row.user_question === "Pertanyaan 2").fallback_used, true);
  assert.deepEqual(lastAeBody, {
    session_id: "sess-memory",
    question: "Pertanyaan 5",
    history: [
      { role: "user", content: "Pertanyaan 2" },
      { role: "assistant", content: "Total omzet Rp 537.951.000." },
      { role: "user", content: "Pertanyaan 3" },
      { role: "assistant", content: "Total omzet Rp 537.951.000." },
      { role: "user", content: "Pertanyaan 4" },
      { role: "assistant", content: "Total omzet Rp 537.951.000." },
    ],
  });

  await chat({ session_id: "sess-isolated", question: "Pertanyaan lain" });
  assert.deepEqual(lastAeBody, {
    session_id: "sess-isolated",
    question: "Pertanyaan lain",
  });

  await chat(
    { session_id: "sess-memory", question: "Pertanyaan admin lain" },
    otherAdminToken,
  );
  assert.deepEqual(lastAeBody, {
    session_id: "sess-memory",
    question: "Pertanyaan admin lain",
  });
});

for (const mode of ["error", "garbage", "slow"]) {
  test(`AE ${mode} -> 200 fallback_used:true + tercatat di log`, async () => {
    aeMode = mode;
    const before = (await logs()).length;
    const r = await chat({ session_id: "sess-002", question: "Halo" });
    assert.equal(r.status, 200);
    assert.deepEqual(lastAeBody, {
      session_id: "sess-002",
      question: "Halo",
    });
    const j = await r.json();
    assert.equal(j.fallback_used, true);
    assert.ok(j.answer.length > 0);
    const all = await logs();
    assert.equal(all.length, before + 1);
    assert.equal(all.at(-1).fallback_used, true);
    assert.equal(all.at(-1).predicted_intent, null);
  });
}

test("chart_data dari AE diteruskan ke frontend", async () => {
  aeMode = "chart";
  const j = await (
    await chat({ session_id: "s-chart", question: "grafik omzet" })
  ).json();
  assert.equal(j.chart_data.labels.length, 2);
  assert.equal(j.chart_data.datasets[0].data[1], 183802000);
  assert.equal(j.rahasia, undefined);
  aeMode = "ok";
});
