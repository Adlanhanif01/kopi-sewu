import pg from "pg";
import { env } from "../config/env.js";

let pool = null;
const reportedErrors = new WeakSet();

function reportPoolError(error) {
  if (error && typeof error === "object") {
    if (reportedErrors.has(error)) return;
    reportedErrors.add(error);
  }
  console.error(`[database] Kesalahan koneksi pool: ${error.message}`);
}

function attachPoolErrorHandlers(target) {
  target?.on?.("error", reportPoolError);
  target?.on?.("connect", (client) => {
    client.on("error", reportPoolError);
  });
}

/** Lazy: pool baru dibuat saat pertama dipakai, sehingga mode mock jalan tanpa DB. */
export function getPool() {
  if (!env.databaseUrl && !pool) throw new Error("DATABASE_URL belum diatur");
  if (!pool) {
    pool = new pg.Pool({
      connectionString: env.databaseUrl,
      ssl: env.databaseSsl ? { rejectUnauthorized: false } : false,
      // Sisakan slot pool sesi untuk instance backend lain dan klien DB.
      max: 5,
    });
    attachPoolErrorHandlers(pool);
  }
  return pool;
}

/** Hanya untuk pengujian otomatis (mengganti pool dengan DB in-memory). */
export function setPool(p) {
  pool = p;
  attachPoolErrorHandlers(pool);
}

export const query = (text, params) => getPool().query(text, params);

/**
 * Jalankan beberapa query dalam satu transaksi DB (semua berhasil atau semua dibatalkan).
 * fn menerima fungsi q(text, params) yang memakai koneksi transaksi tersebut.
 */
export async function withTransaction(fn) {
  const client = await getPool().connect();
  let connectionError = null;
  const onClientError = (error) => {
    connectionError = error;
  };
  client.on("error", onClientError);
  try {
    await client.query("BEGIN");
    const result = await fn((text, params) => client.query(text, params));
    await client.query("COMMIT");
    return result;
  } catch (e) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* koneksi sudah putus: abaikan */
    }
    throw e;
  } finally {
    client.removeListener("error", onClientError);
    client.release(connectionError ?? undefined);
  }
}

/** Ulangi seluruh operasi bila bentrok kunci unik (mis. dua staf mengambil nomor ID yang sama). */
export async function retryOnConflict(fn, attempts = 5) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      if (e?.code !== "23505") throw e;
      last = e;
    }
  }
  throw last;
}
