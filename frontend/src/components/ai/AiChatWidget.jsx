import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Icon from "../Icon.jsx";
import { Pill } from "../ui.jsx";
import RichText from "./RichText.jsx";
import AiChart from "./AiChart.jsx";
import { useFilters } from "../../lib/filters.jsx";
import {
  AI_MAX_QUESTION,
  askAi,
  basisLabels,
  intentLabel,
  newSessionId,
  suggestionsFor,
} from "../../lib/aiChat.js";

const FALLBACK_TEXT =
  "Asisten AI sedang tidak dapat dihubungi. Coba lagi sebentar lagi, atau lihat angka di halaman Laporan.";
const TIMEOUT_TEXT =
  "Asisten AI terlalu lama menjawab. Coba kirim ulang pertanyaan Anda.";
const MAX_KEEP = 40;
const uid = () => Math.random().toString(36).slice(2, 10);

/** Percakapan disimpan per akun di sessionStorage: bertahan saat pindah halaman atau memuat ulang tab. */
function usePersistedChat(userId) {
  const key = `ks_ai_chat_v1_${userId ?? "anon"}`;
  const [state, setState] = useState(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(key));
      if (s?.sessionId && Array.isArray(s.msgs)) return s;
    } catch {
      /* abaikan */
    }
    return { sessionId: newSessionId(), msgs: [] };
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ ...state, msgs: state.msgs.slice(-MAX_KEEP) }),
      );
    } catch {
      /* abaikan */
    }
  }, [key, state]);
  const setMsgs = useCallback(
    (fn) => setState((s) => ({ ...s, msgs: fn(s.msgs) })),
    [],
  );
  const reset = useCallback(
    () => setState({ sessionId: newSessionId(), msgs: [] }),
    [],
  );
  return { sessionId: state.sessionId, msgs: state.msgs, setMsgs, reset };
}

const pickMeta = (r) => ({
  intent: r.intent,
  is_out_of_context: r.is_out_of_context === true,
  demo: r.demo === true,
  fallback_used: r.fallback_used === true,
  fact_blocks_used: r.fact_blocks_used,
  sources_used: r.sources_used,
});

function TypingBubble() {
  return (
    <div
      role="status"
      className="flex w-fit items-center gap-1.5 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 ring-1 ring-line"
    >
      <span className="sr-only">Asisten sedang menyusun jawaban</span>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden
          className="ai-dot size-2 rounded-full bg-amber"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </div>
  );
}

function AiMessage({ m, onRetry, busy }) {
  const [copied, setCopied] = useState(false);
  const meta = m.meta ?? {};
  const basis = basisLabels(meta);
  const intent = intentLabel(meta.intent);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard tidak tersedia */
    }
  };

  if (m.failed)
    return (
      <div className="mr-6 rounded-2xl rounded-bl-md border border-amber/40 bg-amber-soft p-3.5 text-sm text-espresso">
        <p className="flex items-start gap-2 font-semibold text-amber-deep">
          <Icon name="alert" size={16} className="mt-0.5" /> Mode cadangan
        </p>
        <p className="mt-1 leading-relaxed">{m.text}</p>
        {m.q && (
          <button
            type="button"
            onClick={() => onRetry(m)}
            disabled={busy}
            className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-espresso ring-1 ring-line transition hover:bg-sand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-amber"
          >
            <Icon name="refresh" size={14} /> Coba lagi
          </button>
        )}
      </div>
    );

  return (
    <div className="mr-6">
      <div className="rounded-2xl rounded-bl-md bg-white px-4 py-3 text-[0.9rem] leading-relaxed text-espresso ring-1 ring-line">
        <RichText text={m.text} />
        {m.chart_data && <AiChart chartData={m.chart_data} />}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-1">
        {meta.demo && <Pill tone="warn">Jawaban contoh</Pill>}
        {meta.fallback_used && !meta.is_out_of_context && (
          <Pill tone="muted">Jawaban cadangan</Pill>
        )}
        {meta.is_out_of_context ? (
          <Pill tone="muted">Di luar topik Kopi Sewu</Pill>
        ) : (
          intent && <Pill tone="muted">{intent}</Pill>
        )}
        {basis.length > 0 && (
          <span className="text-[11px] leading-snug text-muted">
            Dasar: {basis.join(", ")}
          </span>
        )}
        <button
          type="button"
          onClick={copy}
          aria-label="Salin jawaban"
          className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-muted transition hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
        >
          <Icon name={copied ? "check" : "copy"} size={13} />
          {copied ? "Tersalin" : "Salin"}
        </button>
      </div>
    </div>
  );
}

/**
 * Asisten AI untuk seluruh halaman admin. Dipasang sekali di AdminLayout sehingga ikon chat selalu ada
 * di Ringkasan, Gerobak & Staf, Menu, Transaksi, dan Laporan (desktop maupun mobile).
 */
export default function AiChatWidget({ open, onOpenChange, userId, userName }) {
  const { pathname } = useLocation();
  const f = useFilters();
  const { sessionId, msgs, setMsgs, reset } = usePersistedChat(userId);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState(false);
  const busyRef = useRef(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const fabRef = useRef(null);
  const wasOpen = useRef(open);
  const seen = useRef(msgs.length);

  const offline = msgs.length > 0 && msgs[msgs.length - 1].failed === true;
  const asked = new Set(msgs.filter((m) => m.from === "me").map((m) => m.text));
  const allSuggestions = suggestionsFor(pathname);
  const suggestions = allSuggestions.filter((s) => !asked.has(s));
  const firstName = (userName || "").split(" ")[0];

  const run = useCallback(
    async (question, { addUser = true, dropId } = {}) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setMsgs((m) => {
        const kept = dropId ? m.filter((x) => x.id !== dropId) : m;
        return addUser
          ? [...kept, { id: uid(), from: "me", text: question }]
          : kept;
      });
      setBusy(true);
      try {
        const r = await askAi({
          sessionId,
          question,
          dateRange: f?.start ? { start: f.start, end: f.end } : undefined,
        });
        // Gagal sungguhan = jawaban cadangan milik Express (AI tidak terjangkau): tidak punya `intent`.
        // Jawaban dari layanan AI (punya intent), termasuk penolakan di luar topik, tetap tampil sebagai jawaban.
        const failed = r.fallback_used === true && !r.intent;
        setMsgs((m) => [
          ...m,
          {
            id: uid(),
            from: "ai",
            text: r.answer,
            chart_data: r.chart_data ?? undefined,
            meta: pickMeta(r),
            failed,
            q: failed ? question : undefined,
          },
        ]);
      } catch (e) {
        const timedOut =
          e?.code === "ERR_CANCELED" || e?.name === "TimeoutError";
        setMsgs((m) => [
          ...m,
          {
            id: uid(),
            from: "ai",
            text: timedOut
              ? TIMEOUT_TEXT
              : e?.status
                ? FALLBACK_TEXT
                : (e?.message ?? FALLBACK_TEXT),
            failed: true,
            q: question,
          },
        ]);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [f?.start, f?.end, sessionId, setMsgs],
  );

  const send = (text) => {
    const question = text.trim().slice(0, AI_MAX_QUESTION);
    if (!question) return;
    setQ("");
    if (inputRef.current) inputRef.current.style.height = "";
    run(question);
  };
  const retry = (m) => run(m.q, { addUser: false, dropId: m.id });

  // Gulir ke pesan terbaru.
  useEffect(() => {
    const el = listRef.current;
    if (open && el)
      el.scrollTo({
        top: el.scrollHeight,
        behavior: wasOpen.current ? "smooth" : "auto",
      });
  }, [msgs, busy, open]);

  // Titik "balasan baru" pada ikon saat panel tertutup.
  useEffect(() => {
    if (open) {
      seen.current = msgs.length;
      setUnread(false);
    } else if (msgs.length > seen.current && msgs.at(-1)?.from === "ai") {
      setUnread(true);
    }
  }, [open, msgs]);

  // Fokus: ke kolom ketik di desktop, kembali ke ikon saat ditutup. Di HP tidak memaksa keyboard muncul.
  useEffect(() => {
    if (open && window.matchMedia("(min-width: 1024px)").matches)
      inputRef.current?.focus();
    if (!open && wasOpen.current) fabRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // Esc menutup panel di mana pun fokusnya (tombol "Coba lagi" yang hilang tidak membuat Esc macet).
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onOpenChange(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Kunci gulir halaman di belakang saat panel layar penuh (HP/tablet).
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 1023.98px)").matches)
      return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const grow = (el) => {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  };

  return (
    <>
      {!open && (
        <button
          ref={fabRef}
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Buka Asisten AI"
          aria-haspopup="dialog"
          className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-40 flex size-14 items-center justify-center gap-2 rounded-full bg-gradient-amber text-white shadow-cta ring-4 ring-cream/80 transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber lg:right-8 lg:bottom-8 lg:h-14 lg:w-auto lg:px-5"
        >
          <Icon name="chat" size={24} />
          <span className="hidden text-sm font-bold lg:inline">Tanya AI</span>
          {unread && (
            <span className="absolute -top-0.5 -right-0.5 size-3.5 rounded-full border-2 border-white bg-red" />
          )}
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="Asisten AI Kopi Sewu"
          className="anim-chat fixed inset-0 z-50 flex flex-col overflow-hidden bg-cream lg:inset-auto lg:right-8 lg:bottom-8 lg:h-[min(41rem,calc(100dvh-4rem))] lg:w-[26rem] lg:rounded-3xl lg:shadow-float lg:ring-1 lg:ring-espresso/15"
        >
          <header className="pt-safe bg-gradient-espresso text-cream">
            <div className="flex items-center gap-3 px-4 py-3">
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-amber text-white shadow-cta"
              >
                <Icon name="sparkles" size={20} />
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <h2 className="font-display text-lg">Asisten Kopi Sewu</h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-espresso-muted">
                  <span
                    className={`size-1.5 rounded-full ${offline ? "bg-amber" : "bg-emerald"}`}
                  />
                  {offline
                    ? "Mode cadangan"
                    : busy
                      ? "Menyusun jawaban…"
                      : "Siap menjawab"}
                </p>
              </div>
              {msgs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    reset();
                    setQ("");
                  }}
                  disabled={busy}
                  aria-label="Mulai percakapan baru"
                  title="Percakapan baru"
                  className="grid size-10 place-items-center rounded-xl text-cream/80 transition hover:bg-white/10 hover:text-cream disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-amber"
                >
                  <Icon name="refresh" size={18} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Tutup Asisten AI"
                className="grid size-10 place-items-center rounded-xl text-cream/80 transition hover:bg-white/10 hover:text-cream focus-visible:outline-2 focus-visible:outline-amber"
              >
                <Icon name="x" size={20} />
              </button>
            </div>
          </header>

          <div
            ref={listRef}
            role="log"
            aria-live="polite"
            aria-label="Percakapan"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
          >
            {msgs.length === 0 && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
                  <p className="font-display text-lg text-espresso">
                    Halo{firstName ? `, ${firstName}` : ""}.
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    Tanyakan omzet, menu terlaris, jam ramai, atau selisih
                    setoran. Jawaban memakai rekap data simulasi Agustus–Oktober
                    2026 dan tidak mengikuti filter tanggal di halaman.
                  </p>
                </div>
                <div>
                  <p className="mb-2 px-1 text-xs font-semibold text-muted">
                    Coba tanyakan
                  </p>
                  <ul className="space-y-2">
                    {allSuggestions.map((s) => (
                      <li key={s}>
                        <button
                          type="button"
                          onClick={() => send(s)}
                          disabled={busy}
                          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-espresso ring-1 ring-line transition hover:bg-amber-soft hover:ring-amber/40 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-amber"
                        >
                          {s}
                          <Icon
                            name="arrowRight"
                            size={16}
                            className="text-amber-deep"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {msgs.map((m) =>
              m.from === "me" ? (
                <p
                  key={m.id}
                  className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-espresso px-4 py-2.5 text-[0.9rem] leading-relaxed break-words whitespace-pre-line text-cream"
                >
                  {m.text}
                </p>
              ) : (
                <AiMessage key={m.id} m={m} onRetry={retry} busy={busy} />
              ),
            )}
            {busy && <TypingBubble />}
          </div>

          <div className="pb-safe border-t border-line bg-white/80 px-3 pt-2.5 pb-3 backdrop-blur">
            {msgs.length > 0 && !busy && suggestions.length > 0 && (
              <div className="no-scrollbar -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-0.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="min-h-9 shrink-0 rounded-full bg-sand px-3 text-xs font-semibold text-espresso transition hover:bg-amber-soft focus-visible:outline-2 focus-visible:outline-amber"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(q);
              }}
              className="flex items-end gap-2 rounded-2xl border-2 border-line bg-white p-1.5 transition-colors focus-within:border-amber"
            >
              <textarea
                ref={inputRef}
                value={q}
                rows={1}
                maxLength={AI_MAX_QUESTION}
                onChange={(e) => {
                  setQ(e.target.value);
                  grow(e.target);
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    send(q);
                  }
                }}
                placeholder="Tulis pertanyaan Anda…"
                aria-label="Pertanyaan untuk Asisten AI"
                enterKeyHint="send"
                className="max-h-32 min-h-10 w-full resize-none bg-transparent px-2.5 py-2 text-base outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={busy || !q.trim()}
                aria-label="Kirim pertanyaan"
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-amber text-white transition disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
              >
                <Icon name="send" size={18} />
              </button>
            </form>
            <p className="mt-2 px-1 text-[11px] leading-snug text-muted">
              {q.length > 800
                ? `${q.length}/${AI_MAX_QUESTION} karakter`
                : "AI bisa keliru. Periksa angka penting di halaman Laporan."}
            </p>
          </div>
        </section>
      )}
    </>
  );
}
