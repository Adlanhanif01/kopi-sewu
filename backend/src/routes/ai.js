import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { parse } from "../lib/filters.js";
import { buildFallbackChart } from "../lib/aiChartFallback.js";

// POST /api/v1/ai/chat  (khusus admin; middleware dipasang di routes/index.js)
// Express meneruskan ke FastAPI Tim AE (POST {AI_SERVICE_URL}/chat) lalu mencatat ke ai_chat_logs.
// Kontrak: docs/handoff-ds/04_kontrak_data_dan_handoff_fs_ae.md bagian 2.4 (sinkron DS-AE v2, 10 Des).
//  - Request ke AE berisi { session_id, question, history? }. date_range tidak diteruskan (fase lanjut).
//  - Respons AE: intent, confidence, is_out_of_context, answer, sources_used, fact_blocks_used, fallback_used,
//    chart_data (opsional, untuk grafik di UI; diteruskan apa adanya setelah disanitasi).
//  - AE mati / timeout / respons rusak -> 200 dengan fallback_used:true (UI menampilkan "Mode cadangan").
const router = Router();

export const FALLBACK_TEXT =
  "Maaf, asisten AI sedang tidak dapat dihubungi. Silakan coba lagi sebentar lagi atau lihat tabel rekap pada dasbor.";

const bodySchema = z.object({
  session_id: z
    .string()
    .trim()
    .min(1, "session_id wajib diisi")
    .max(50, "session_id maksimal 50 karakter"),
  question: z
    .string()
    .trim()
    .min(1, "Pertanyaan wajib diisi")
    .max(1000, "Pertanyaan maksimal 1000 karakter"),
  // Opsional / fase lanjut: divalidasi longgar, tidak diteruskan ke AE.
  date_range: z
    .object({ start: z.string().max(10), end: z.string().max(10) })
    .partial()
    .nullish(),
});

const strArray = (v) =>
  Array.isArray(v)
    ? v.filter((x) => typeof x === "string").slice(0, 20)
    : undefined;

const CHART_MAX_BYTES = 20000;

/**
 * chart_data dari AE dipakai frontend untuk menggambar grafik. Bentuk isinya (labels/datasets, data[], dst.)
 * ditoleransi oleh frontend, jadi di sini cukup dipastikan berupa objek/array JSON biasa dan tidak terlalu besar.
 */
export function sanitizeChartData(v) {
  if (!v || typeof v !== "object") return undefined;
  try {
    const json = JSON.stringify(v);
    if (json.length > CHART_MAX_BYTES) return undefined;
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

/** Ambil hanya field yang dikenal dari respons AE (tidak meneruskan apa pun yang tak terduga). */
export function normalizeAiResponse(raw) {
  if (
    !raw ||
    typeof raw !== "object" ||
    typeof raw.answer !== "string" ||
    !raw.answer.trim()
  )
    return null;
  const out = {
    answer: raw.answer,
    fallback_used: raw.fallback_used === true,
    is_out_of_context: raw.is_out_of_context === true,
  };
  if (typeof raw.intent === "string" && raw.intent) out.intent = raw.intent;
  if (typeof raw.confidence === "number" && Number.isFinite(raw.confidence))
    out.confidence = Math.min(1, Math.max(0, raw.confidence));
  const sources = strArray(raw.sources_used ?? raw.data_sources_used); // toleran nama lama
  if (sources) out.sources_used = sources;
  const blocks = strArray(raw.fact_blocks_used);
  if (blocks) out.fact_blocks_used = blocks;
  const chart = sanitizeChartData(raw.chart_data);
  if (chart) out.chart_data = chart;
  return out;
}

async function loadHistory(userId, sessionId) {
  const { rows } = await query(
    `SELECT user_question, ai_response
       FROM ai_chat_logs
      WHERE user_id = $1 AND session_id = $2
        AND (fallback_used = FALSE OR predicted_intent IS NOT NULL)
      ORDER BY created_at DESC, chat_id DESC
      LIMIT 3`,
    [userId, sessionId],
  );
  return rows
    .reverse()
    .flatMap((row) => [
      { role: "user", content: row.user_question },
      { role: "assistant", content: row.ai_response },
    ]);
}

async function callAi({ session_id, question, history }) {
  try {
    const res = await fetch(`${env.aiServiceUrl.replace(/\/+$/, "")}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id,
        question,
        ...(history.length > 0 && { history }),
      }),
      signal: AbortSignal.timeout(env.aiTimeoutMs),
    });
    if (!res.ok) throw new Error(`AI service HTTP ${res.status}`);
    const data = normalizeAiResponse(await res.json());
    if (!data) throw new Error("Respons AI service tidak valid");
    return data;
  } catch (e) {
    console.warn(`[ai] fallback dipakai: ${e.message}`);
    return {
      answer: FALLBACK_TEXT,
      fallback_used: true,
      is_out_of_context: false,
    };
  }
}

async function saveLog(userId, { session_id, question }, r) {
  try {
    await query(
      `INSERT INTO ai_chat_logs
         (user_id, session_id, user_question, predicted_intent, intent_confidence,
          is_out_of_context, ai_response, fallback_used)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        userId ?? null,
        session_id,
        question,
        r.intent ? r.intent.slice(0, 40) : null, // kolom VARCHAR(40)
        r.confidence ?? null,
        r.is_out_of_context,
        r.answer,
        r.fallback_used,
      ],
    );
  } catch (e) {
    // Gagal mencatat log tidak boleh menggagalkan jawaban untuk admin.
    console.error(`[ai] gagal menyimpan ai_chat_logs: ${e.message}`);
  }
}

router.post("/chat", async (req, res, next) => {
  try {
    const body = parse(bodySchema, req.body ?? {});
    const history = await loadHistory(req.user.user_id, body.session_id);
    const result = await callAi({ ...body, history });
    // AE tidak mengirim chart_data padahal admin minta grafik -> buat dari data dasbor (lib/aiChartFallback.js).
    if (
      !result.chart_data &&
      !result.fallback_used &&
      !result.is_out_of_context
    ) {
      const chart = sanitizeChartData(await buildFallbackChart(body.question));
      if (chart) result.chart_data = chart;
    }
    await saveLog(req.user?.user_id, body, result);
    res.json(result);
  } catch (e) {
    next(e);
  }
});

export default router;
