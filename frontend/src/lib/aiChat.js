import { api } from "./api.js";
import { EP } from "./endpoints.js";

/* ------------------------------------------------------------------------------------------
 * ASISTEN AI. Frontend HANYA memanggil Express, tidak pernah memanggil layanan AI langsung.
 *
 *   Browser -> POST /api/v1/ai/chat (Express, wajib login admin)
 *           -> POST {AI_SERVICE_URL}/chat (FastAPI di Railway) -> dicatat ke ai_chat_logs
 *
 * POST /api/v1/ai/chat
 *   body  { session_id: string, question: string, date_range?: { start, end } }
 *   200   {
 *           answer: string,                 // WAJIB
 *           fallback_used?: boolean,        // true -> UI menampilkan "Mode cadangan"
 *           is_out_of_context?: boolean,    // true -> pertanyaan ditolak guardrail
 *           intent?: string,                // tanya_penjualan_dan_menu | tanya_operasional_dan_strategi
 *                                           //   | tanya_rekonsiliasi_setoran | di_luar_konteks
 *           confidence?: number,            // 0..1
 *           sources_used?: string[],        // mis. ["RAG-01","RAG-06"]
 *           fact_blocks_used?: string[],    // mis. ["facts_omzet_penjualan"]
 *           chart_data?: object             // bila ada, digambar oleh components/ai/AiChart.jsx
 *                                           //   (bentuk yang dikenal: lib/aiChart.js)
 *         }
 *   date_range diterima Express tetapi belum diteruskan ke FastAPI (data tetap Agt-Okt 2026).
 *
 * 404/501 -> jawaban contoh (demo: true). Error lain dilempar ke pemanggil -> UI menampilkan
 * mode cadangan dengan tombol "Coba lagi".
 * ---------------------------------------------------------------------------------------- */

/** Batas tunggu di browser. Sedikit di atas AI_SERVICE_TIMEOUT_MS backend agar fallback server sempat tampil. */
export const AI_CLIENT_TIMEOUT_MS = 45000;
export const AI_MAX_QUESTION = 1000;

export async function askAi({ sessionId, question, dateRange }) {
  try {
    const r = await api(EP.aiChat, {
      method: "POST",
      signal: AbortSignal.timeout(AI_CLIENT_TIMEOUT_MS),
      body: JSON.stringify({
        session_id: sessionId,
        question,
        ...(dateRange?.start && dateRange?.end && { date_range: dateRange }),
      }),
    });
    return { ...r, demo: false };
  } catch (e) {
    if (e.status === 404 || e.status === 501) {
      return {
        answer:
          "Ini jawaban contoh: Asisten AI belum tersambung ke server. Setelah endpoint /ai/chat aktif, pertanyaan Anda akan dijawab dari data penjualan.",
        fallback_used: false,
        demo: true,
      };
    }
    throw e;
  }
}

export const newSessionId = () =>
  `sess-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

const INTENT_LABEL = {
  tanya_penjualan_dan_menu: "Penjualan & menu",
  tanya_operasional_dan_strategi: "Operasional & strategi",
  tanya_rekonsiliasi_setoran: "Rekonsiliasi setoran",
  di_luar_konteks: "Di luar konteks",
};
export const intentLabel = (k) => INTENT_LABEL[k] ?? null;

const FACT_LABEL = {
  facts_omzet_penjualan: "Omzet & penjualan",
  facts_menu_produk: "Menu & produk",
  facts_performa_gerobak_lokasi: "Gerobak & lokasi",
  facts_rekonsiliasi_setoran: "Rekonsiliasi setoran",
  facts_rekomendasi_operasional: "Rekomendasi operasional",
  facts_prediksi_stok_cup: "Prediksi stok cup",
};
/** Nama dasar jawaban yang ramah dibaca; jatuh ke kode sumber (RAG-01, ...) bila tak ada blok fakta. */
export function basisLabels(meta = {}) {
  const facts = (meta.fact_blocks_used ?? []).map((k) => FACT_LABEL[k] ?? k);
  return facts.length ? facts : (meta.sources_used ?? []);
}

/** Saran pertanyaan sesuai halaman admin yang sedang dibuka. */
const SUGGEST = {
  ringkasan: [
    "Ringkas performa penjualan Kopi Sewu",
    "Menu apa yang paling laris?",
    "Jam berapa paling ramai?",
    "Gerobak mana yang omzetnya tertinggi?",
  ],
  gerobak: [
    "Bandingkan omzet tiap gerobak",
    "Gerobak mana yang perlu perhatian?",
    "Apa rekomendasi operasional untuk gerobak?",
  ],
  menu: [
    "Menu apa yang paling laris dan paling untung?",
    "Menu mana yang penjualannya rendah?",
    "Berapa cup yang perlu disiapkan besok?",
  ],
  transaksi: [
    "Berapa total omzet dan jumlah transaksi?",
    "Bagaimana porsi pembayaran QRIS dan tunai?",
    "Jam berapa transaksi paling banyak?",
  ],
  laporan: [
    "Apakah ada selisih setoran?",
    "Berapa cup yang perlu disiapkan besok?",
    "Apa rekomendasi operasional minggu ini?",
  ],
};
export function suggestionsFor(pathname = "") {
  const seg = pathname.replace(/^\/admin\/?/, "").split("/")[0];
  return SUGGEST[seg || "ringkasan"] ?? SUGGEST.ringkasan;
}
