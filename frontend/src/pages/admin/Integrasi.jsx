import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import Card from "../../components/Card.jsx";
import Icon from "../../components/Icon.jsx";
import { PageHeader, Pill, btnGhost } from "../../components/ui.jsx";
import { api } from "../../lib/api.js";
import { askAi } from "../../lib/aiChat.js";
import { REGISTRY } from "../../lib/endpoints.js";

// ini buat pengembangan (npm run dev). Mengecek tiap endpoint GET: live / masih placeholder / error.
// POST/PATCH yang menulis data TIDAK dipanggil otomatis. Asisten AI dites lewat tombol (hanya membaca).
const BADGE = {
  live: ["ok", "Live"],
  placeholder: ["warn", "Placeholder"],
  error: ["bad", "Error"],
  skip: ["muted", "Tidak dites"],
  checking: ["muted", "Mengecek…"],
};

async function probe(row) {
  if (row.test !== "get")
    return {
      state: "skip",
      detail: row.method === "GET" ? "" : `${row.method} menulis data`,
    };
  try {
    await api(row.path);
    return { state: "live", detail: "200 OK" };
  } catch (e) {
    if (e.status === 404 || e.status === 501)
      return { state: "placeholder", detail: `HTTP ${e.status}` };
    return {
      state: "error",
      detail: e.status ? `HTTP ${e.status}: ${e.message}` : e.message,
    };
  }
}

export default function Integrasi() {
  const [res, setRes] = useState({});
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    setRes(
      Object.fromEntries(REGISTRY.map((r) => [r.id, { state: "checking" }])),
    );
    const out = await Promise.all(
      REGISTRY.map(async (r) => [r.id, await probe(r)]),
    );
    setRes(Object.fromEntries(out));
    setBusy(false);
  }, []);
  useEffect(() => {
    if (import.meta.env.DEV) run();
  }, [run]);

  if (!import.meta.env.DEV) return <Navigate to="/admin" replace />;

  const testAi = async () => {
    setAi({ loading: true });
    try {
      const r = await askAi({
        sessionId: "sess-integrasi",
        question: "Tes koneksi: sebutkan menu terlaris.",
      });
      setAi({ r });
    } catch (e) {
      setAi({ error: e.message });
    }
  };

  const count = (s) => REGISTRY.filter((r) => res[r.id]?.state === s).length;

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        eyebrow="PENGEMBANGAN / STATUS INTEGRASI"
        title="Endpoint: live atau placeholder?"
        subtitle="Untuk tim Backend & AI. Bagian placeholder otomatis berganti ke data asli begitu endpoint-nya merespons 200."
        right={
          <button onClick={run} disabled={busy} className={btnGhost}>
            <Icon
              name="refresh"
              size={14}
              className={busy ? "animate-spin" : ""}
            />{" "}
            Cek ulang
          </button>
        }
      />

      <div className="mt-4 flex flex-wrap gap-2">
        <Pill tone="ok">{count("live")} live</Pill>
        <Pill tone="warn">{count("placeholder")} placeholder</Pill>
        <Pill tone="bad">{count("error")} error</Pill>
      </div>

      <Card
        className="mt-4"
        title="Daftar endpoint"
        subtitle="Sumber: src/lib/endpoints.js • kontrak: docs/KONTRAK_FRONTEND_PLACEHOLDER.md"
      >
        {/* HP: kartu */}
        <ul className="divide-y divide-line md:hidden">
          {REGISTRY.map((r) => {
            const s = res[r.id]?.state ?? "checking";
            return (
              <li key={r.id} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <code className="min-w-0 break-all text-xs font-bold text-espresso">
                    {r.method} {r.path}
                  </code>
                  <Pill tone={BADGE[s][0]}>{BADGE[s][1]}</Pill>
                </div>
                <p className="mt-1 text-xs text-muted">{r.ui}</p>
                <p className="text-[11px] text-muted">
                  Pemilik: {r.owner} · Sumber: {r.source}
                </p>
                {res[r.id]?.detail && (
                  <p className="text-[11px] text-muted">{res[r.id].detail}</p>
                )}
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="bg-cream text-left text-[11px] tracking-wider text-muted">
                {[
                  "ENDPOINT",
                  "PEMILIK",
                  "DIPAKAI DI",
                  "SUMBER DATA",
                  "STATUS",
                ].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {REGISTRY.map((r) => {
                const s = res[r.id]?.state ?? "checking";
                return (
                  <tr key={r.id} className="border-t border-line align-top">
                    <td className="px-3 py-3">
                      <code className="text-xs font-bold text-espresso">
                        {r.method} {r.path}
                      </code>
                    </td>
                    <td className="px-3 py-3">{r.owner}</td>
                    <td className="px-3 py-3 text-muted">{r.ui}</td>
                    <td className="px-3 py-3 text-xs text-muted">{r.source}</td>
                    <td className="px-3 py-3">
                      <Pill tone={BADGE[s][0]}>{BADGE[s][1]}</Pill>
                      {res[r.id]?.detail && (
                        <p className="mt-1 text-[11px] text-muted">
                          {res[r.id].detail}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        className="mt-4"
        title="Tes Asisten AI"
        subtitle="Mengirim satu pertanyaan contoh lewat POST /ai/chat (hanya membaca)."
      >
        <button onClick={testAi} disabled={ai?.loading} className={btnGhost}>
          <Icon name="sparkles" size={14} /> Kirim pertanyaan tes
        </button>
        {ai?.loading && (
          <p className="mt-3 text-sm text-muted">Menunggu jawaban…</p>
        )}
        {ai?.error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-soft p-3 text-xs text-red"
          >
            {ai.error}
          </p>
        )}
        {ai?.r && (
          <pre className="mt-3 max-h-72 overflow-auto rounded-xl bg-cream p-3 text-xs">
            {JSON.stringify(ai.r, null, 2)}
          </pre>
        )}
      </Card>
    </div>
  );
}
