import { useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import { Pill } from "./ui.jsx";
import { askAi } from "../lib/aiChat.js";
import { cartLabel, rupiah } from "../lib/format.js";

const CHIPS = [
  "Menu terlaris periode ini",
  "Bandingkan omzet gerobak",
  "Kapan jam paling ramai?",
];
const FALLBACK_TEXT =
  "Asisten AI sedang tidak tersedia. Rekap statis di bawah tetap bisa Anda gunakan.";

// Frontend -> Express (/ai/chat) -> FastAPI Tim AE. Tidak pernah memanggil AI langsung.
// Kontrak request/response: lib/aiChat.js. Props: carts (untuk rekap statis), dateRange (opsional).
export default function AiPanel({ carts, dateRange }) {
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [sessionId] = useState(
    () => `sess-${Math.random().toString(36).slice(2, 10)}`,
  );
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [msgs, busy]);

  const ask = async (text) => {
    const question = text.trim();
    if (!question || busy) return;
    setMsgs((m) => [...m, { from: "me", text: question }]);
    setQ("");
    setBusy(true);
    try {
      const r = await askAi({ sessionId, question, dateRange });
      setOffline(Boolean(r.fallback_used));
      setMsgs((m) => [...m, { from: "ai", text: r.answer, meta: r }]);
    } catch {
      setOffline(true);
      setMsgs((m) => [
        ...m,
        { from: "ai", text: FALLBACK_TEXT, meta: { fallback_used: true } },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!chatOpen && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="Buka Asisten AI"
          aria-expanded={false}
          aria-controls="ai-chat-panel"
          className="fixed right-4 z-40 grid size-14 place-items-center rounded-full bg-gradient-amber text-white shadow-cta transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber xl:hidden"
          style={{
            bottom: "calc(env(safe-area-inset-bottom, 0px) + 1.5rem)",
          }}
        >
          <Icon name="sparkles" size={24} />
        </button>
      )}
      <aside
        id="ai-chat-panel"
        className={`flex flex-col overflow-hidden rounded-2xl bg-white shadow-card ${
          chatOpen
            ? "fixed bottom-[calc(env(safe-area-inset-bottom,0px)+1rem)] right-4 z-50 h-[min(42rem,calc(100dvh-2rem))] w-[min(24rem,calc(100vw-2rem))] xl:bottom-auto xl:right-auto xl:z-auto xl:h-auto xl:w-auto"
            : "hidden xl:flex"
        } xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)]`}
        aria-label="Asisten AI"
      >
      <header className="flex items-center gap-3 border-b border-line p-4">
        <span
          className="bg-gradient-amber grid size-10 place-items-center rounded-xl text-white"
          aria-hidden
        >
          <Icon name="sparkles" size={20} />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg leading-tight text-espresso">Asisten AI</h2>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <span
              className={`size-1.5 rounded-full ${offline ? "bg-amber" : "bg-emerald"}`}
            />
            {offline ? "Mode cadangan" : "Siap menjawab"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setChatOpen(false)}
          aria-label="Tutup Asisten AI"
          className="ml-auto grid size-9 place-items-center rounded-lg text-muted hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber xl:hidden"
        >
          <Icon name="x" size={18} />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {offline && (
          <div
            role="status"
            className="mb-3 rounded-xl border border-amber/40 bg-amber-soft p-3 text-xs"
          >
            <p className="font-bold text-amber-deep">Mode cadangan aktif</p>
            <p className="mt-1 text-espresso">
              AI sementara tidak tersedia. Menampilkan rekap statis terbaru.
            </p>
          </div>
        )}

        {msgs.length === 0 && (
          <p className="rounded-2xl bg-cream p-4 text-sm text-muted">
            Tanyakan omzet, menu terlaris, atau jam ramai. Jawaban diambil dari
            data periode yang tampil di dasbor.
          </p>
        )}

        <div className="space-y-3" aria-live="polite">
          {msgs.map((m, i) => {
            const meta = m.meta ?? {};
            return (
              <div key={i} className={m.from === "me" ? "ml-8" : "mr-4"}>
                <p
                  className={`whitespace-pre-line rounded-2xl px-4 py-3 text-sm ${
                    m.from === "me"
                      ? "rounded-br-md bg-espresso text-cream"
                      : "rounded-bl-md bg-sand text-espresso"
                  }`}
                >
                  {m.text}
                </p>
                {m.from === "ai" && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {meta.demo && <Pill tone="warn">Jawaban contoh</Pill>}
                    {meta.is_out_of_context && (
                      <Pill tone="muted">Di luar konteks</Pill>
                    )}
                    {meta.intent && <Pill tone="muted">{meta.intent}</Pill>}
                    {meta.sources_used?.length > 0 && (
                      <span className="text-[11px] text-muted">
                        Sumber: {meta.sources_used.join(", ")}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {busy && (
            <p className="flex items-center gap-2 text-xs text-muted">
              <span className="size-3.5 animate-spin rounded-full border-2 border-amber/30 border-t-amber" />{" "}
              Menyusun jawaban…
            </p>
          )}
          <div ref={endRef} />
        </div>

        <details open className="mt-4 rounded-2xl border border-line">
          <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-bold text-espresso">
            Tabel Rekap Statis
          </summary>
          <table className="mx-3 mb-3 w-[calc(100%-1.5rem)] text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 font-semibold">Gerobak</th>
                <th className="text-right font-semibold">Omzet</th>
              </tr>
            </thead>
            <tbody>
              {carts.map((c) => (
                <tr key={c.cart_id} className="border-t border-black/5">
                  <td className="py-1.5 font-semibold">
                    {cartLabel(c.cart_id)}
                  </td>
                  <td className="text-right tabular-nums">
                    {rupiah(c.total_revenue_idr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>

      <div className="border-t border-line p-3">
        <div className="no-scrollbar -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1">
          {CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => ask(c)}
              disabled={busy}
              className="min-h-9 shrink-0 rounded-full bg-sand px-3 text-xs font-semibold text-espresso transition hover:bg-amber-soft disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-amber"
            >
              {c}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
          className="flex items-end gap-2 rounded-2xl border-2 border-line bg-cream p-2 focus-within:border-amber"
        >
          <textarea
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(q);
              }
            }}
            rows={2}
            placeholder="Tulis pertanyaan Anda…"
            aria-label="Pertanyaan untuk Asisten AI"
            className="w-full resize-none bg-transparent px-2 py-1 text-sm outline-none"
          />
          <button
            type="submit"
            disabled={busy || !q.trim()}
            aria-label="Kirim"
            className="bg-gradient-amber grid size-10 shrink-0 place-items-center rounded-xl text-white disabled:opacity-40"
          >
            <Icon name="send" size={18} />
          </button>
        </form>
      </div>
      </aside>
    </>
  );
}
