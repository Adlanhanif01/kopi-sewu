// Penyiar real-time posisi gerobak ke peta customer lewat Server-Sent Events (SSE).
// - Perubahan (lokasi baru, mulai/selesai shift, izin admin) memanggil publish() -> disiarkan <1 detik.
// - Setiap TICK_MS server menghitung ulang snapshot dari DB dan menyiarkan bila berubah. Ini menutup
//   perubahan yang berbasis waktu (tanda "live" padam, lewat jam closing) dan membuat beberapa instance
//   server tetap sinkron (cadangan bila publish() terjadi di instance lain).
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { now } from "./clock.js";
import { wibParts, closingInfo } from "./staffRules.js";
import { fetchPublicCarts } from "./publicCarts.js";

export const TICK_MS = 15_000;
export const CACHE_MS = 2_000;
export const MAX_CLIENTS = 300;

const clients = new Set();
let cache = null;
let cacheAt = 0;
let lastKey = null;
let timer = null;
let pending = null;

async function compute() {
  const t = now();
  const w = wibParts(t);
  const dayClosed = closingInfo(w, env.staffClosingTime).is_closed;
  // `today`: shift hari sebelumnya yang lupa ditutup tidak ikut tampil sebagai buka.
  return fetchPublicCarts(query, {
    today: w.date,
    dayClosed,
    nowMs: t.getTime(),
  });
}

/** Snapshot terbaru; hasil di-cache singkat agar banyak pengunjung tidak membebani DB. */
export async function getSnapshot(maxAgeMs = CACHE_MS) {
  if (cache && Date.now() - cacheAt < maxAgeMs) return cache;
  cache = await compute();
  cacheAt = Date.now();
  return cache;
}

export const frame = (snap) =>
  `event: carts\ndata: ${JSON.stringify({ ...snap, generated_at: now().toISOString() })}\n\n`;

function writeAll(text) {
  for (const res of clients) {
    try {
      res.write(text);
    } catch {
      clients.delete(res);
    }
  }
}

async function broadcast() {
  if (!clients.size) return;
  const snap = await getSnapshot(0);
  const key = JSON.stringify(snap);
  if (key === lastKey) return;
  lastKey = key;
  writeAll(frame(snap));
}

/** Beri tahu bahwa data peta berubah. Beberapa panggilan berdekatan digabung jadi satu siaran. */
export function publish() {
  cacheAt = 0; // data berubah: kiriman GET berikutnya harus membaca DB, bukan cache
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    broadcast().catch((e) =>
      console.error("[cartHub] gagal siaran:", e.message),
    );
  }, 300);
  pending.unref?.();
}

function ensureTimer() {
  if (timer) return;
  timer = setInterval(() => {
    writeAll(": ping\n\n"); // jaga koneksi dari pemutusan proxy
    broadcast().catch((e) => console.error("[cartHub] tick gagal:", e.message));
  }, TICK_MS);
  timer.unref?.();
}

export function addClient(res) {
  if (clients.size >= MAX_CLIENTS) return false;
  clients.add(res);
  ensureTimer();
  return true;
}

export function removeClient(res) {
  clients.delete(res);
  if (!clients.size && timer) {
    clearInterval(timer);
    timer = null;
  }
}

export const clientCount = () => clients.size;
// Hanya untuk pengujian
export const _reset = () => {
  cache = null;
  lastKey = null;
};
