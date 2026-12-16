import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { query, withTransaction } from "../db/pool.js";

const BATCH_SIZE = 25;
const LOCK_SECONDS = 90;
const MAX_RETRY_SECONDS = 3600;

let timer = null;
let running = false;

export async function queueSpreadsheetSync(q, transactionId) {
  await q(
    `INSERT INTO transaction_spreadsheet_sync (transaction_id)
     VALUES ($1)
     ON CONFLICT (transaction_id) DO UPDATE
       SET version = transaction_spreadsheet_sync.version + 1,
           attempts = 0,
           next_attempt_at = NOW(),
           last_error = NULL,
           updated_at = NOW()`,
    [transactionId],
  );
}

function webhookUrl() {
  try {
    const url = new URL(env.spreadsheetWebhookUrl);
    if (
      url.protocol === "https:" &&
      url.hostname === "script.google.com" &&
      url.pathname.startsWith("/macros/s/") &&
      url.pathname.endsWith("/exec")
    ) {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function spreadsheetLink() {
  try {
    const url = new URL(env.spreadsheetUrl);
    if (
      url.protocol === "https:" &&
      url.hostname === "docs.google.com" &&
      url.pathname.startsWith("/spreadsheets/d/")
    ) {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function isSpreadsheetSyncConfigured() {
  return Boolean(
    spreadsheetLink() &&
      webhookUrl() &&
      env.spreadsheetWebhookToken.length >= 32,
  );
}

async function claimBatch() {
  const lockToken = randomUUID();
  const rows = await withTransaction(async (q) => {
    const result = await q(
      `WITH candidates AS (
         SELECT transaction_id
           FROM transaction_spreadsheet_sync
          WHERE version > synced_version
            AND next_attempt_at <= NOW()
            AND (locked_until IS NULL OR locked_until < NOW())
          ORDER BY updated_at, transaction_id
          LIMIT $1
          FOR UPDATE SKIP LOCKED
       )
       UPDATE transaction_spreadsheet_sync AS sync
          SET lock_token = $2,
              locked_until = NOW() + ($3 * INTERVAL '1 second'),
              attempts = sync.attempts + 1
         FROM candidates
        WHERE sync.transaction_id = candidates.transaction_id
       RETURNING sync.transaction_id, sync.version, sync.attempts`,
      [BATCH_SIZE, lockToken, LOCK_SECONDS],
    );
    return result.rows;
  });
  return { lockToken, rows };
}

async function loadTransactions(ids) {
  const { rows } = await query(
    `SELECT t.transaction_id,
            to_char(t.transaction_timestamp, 'YYYY-MM-DD HH24:MI:SS') AS timestamp,
            t.shift_id, t.cart_id, c.cart_name, c.staff_alias,
            l.location_name, t.menu_id, t.menu_name, t.category, t.unit_type,
            t.qty, t.unit_price, t.total_price, t.hpp_asumsi_total,
            t.payment_method, t.order_type
       FROM transactions t
       JOIN carts c ON c.cart_id = t.cart_id
       JOIN locations l ON l.location_id = t.location_id
      WHERE t.transaction_id = ANY($1::varchar[])`,
    [ids],
  );
  return new Map(rows.map((row) => [row.transaction_id, row]));
}

export async function validateWebhookResponse(response, eventCount) {
  let result;
  try {
    result = JSON.parse(await response.text());
  } catch {
    const contentType = response.headers.get("content-type") ?? "unknown";
    throw new Error(
      `Webhook spreadsheet merespons HTTP ${response.status} dengan ${contentType}, bukan JSON. Periksa URL /exec, izin akses web app, dan versi deployment Apps Script.`,
    );
  }
  if (!response.ok || result?.ok !== true) {
    throw new Error(
      result?.error || `Webhook spreadsheet merespons HTTP ${response.status}`,
    );
  }
  if (Number(result.processed) !== eventCount) {
    throw new Error(
      `Webhook spreadsheet mengonfirmasi ${result.processed ?? 0} dari ${eventCount} transaksi.`,
    );
  }
}

async function postEvents(url, events) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: env.spreadsheetWebhookToken,
        events,
      }),
      signal: controller.signal,
    });
    await validateWebhookResponse(response, events.length);
  } finally {
    clearTimeout(timeout);
  }
}

async function markSynced(rows, lockToken) {
  await withTransaction(async (q) => {
    for (const row of rows) {
      await q(
        `UPDATE transaction_spreadsheet_sync
            SET synced_version = GREATEST(synced_version, $3),
                locked_until = NULL,
                lock_token = NULL,
                last_error = NULL,
                last_synced_at = NOW()
          WHERE transaction_id = $1 AND lock_token = $2`,
        [row.transaction_id, lockToken, row.version],
      );
    }
  });
}

async function markRetry(rows, lockToken, error) {
  await withTransaction(async (q) => {
    for (const row of rows) {
      const delaySeconds = Math.min(
        MAX_RETRY_SECONDS,
        10 * 2 ** Math.min(Number(row.attempts) - 1, 8),
      );
      await q(
        `UPDATE transaction_spreadsheet_sync
            SET locked_until = NULL,
                lock_token = NULL,
                next_attempt_at = CASE
                  WHEN version > $3 THEN NOW()
                  ELSE NOW() + ($4 * INTERVAL '1 second')
                END,
                last_error = $5
          WHERE transaction_id = $1 AND lock_token = $2`,
        [
          row.transaction_id,
          lockToken,
          row.version,
          delaySeconds,
          String(error?.message ?? error).slice(0, 500),
        ],
      );
    }
  });
}

export async function processSpreadsheetSyncBatch() {
  if (!isSpreadsheetSyncConfigured()) {
    return { processed: 0, skipped: true };
  }
  const url = webhookUrl();
  const { lockToken, rows } = await claimBatch();
  if (!rows.length) return { processed: 0, skipped: false };

  try {
    const transactions = await loadTransactions(
      rows.map((row) => row.transaction_id),
    );
    const events = rows.map((row) => {
      const transaction = transactions.get(row.transaction_id);
      return {
        transaction_id: row.transaction_id,
        version: Number(row.version),
        action: transaction ? "upsert" : "delete",
        transaction: transaction ?? null,
      };
    });
    await postEvents(url, events);
    await markSynced(rows, lockToken);
    return { processed: rows.length, skipped: false };
  } catch (error) {
    await markRetry(rows, lockToken, error);
    console.error(
      `[spreadsheet-sync] Gagal menyinkronkan ${rows.length} transaksi: ${error.message}`,
    );
    return { processed: 0, failed: rows.length, skipped: false };
  }
}

export function startSpreadsheetSync() {
  if (timer) return;
  if (!isSpreadsheetSyncConfigured()) {
    if (env.spreadsheetUrl || env.spreadsheetWebhookUrl) {
      console.warn(
        "[spreadsheet-sync] Sinkronisasi belum aktif; periksa URL Google Sheets, URL Apps Script, dan token minimal 32 karakter.",
      );
    }
    return;
  }

  const run = async () => {
    if (running) return;
    running = true;
    try {
      await processSpreadsheetSyncBatch();
    } catch (error) {
      console.error(`[spreadsheet-sync] Worker gagal: ${error.message}`);
    } finally {
      running = false;
    }
  };
  void run();
  const intervalMs =
    Number.isFinite(env.spreadsheetSyncIntervalMs) &&
    env.spreadsheetSyncIntervalMs >= 1000
      ? env.spreadsheetSyncIntervalMs
      : 10000;
  timer = setInterval(run, intervalMs);
  timer.unref();
}

export function stopSpreadsheetSync() {
  if (timer) clearInterval(timer);
  timer = null;
}
