import { useCallback, useEffect, useState } from "react";
import Icon from "../Icon.jsx";
import { api } from "../../lib/api.js";
import { cartLabel } from "../../lib/format.js";
import { Sheet } from "../staff/Overlays.jsx";

export default function VoidRequests({ onDecided }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null); // { row, approve }
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api("/admin/void-requests")
      .then((d) => {
        setRows(d.rows);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const decide = async () => {
    setBusy(true);
    try {
      await api(`/admin/void-requests/${confirm.row.request_id}`, {
        method: "POST",
        body: { approve: confirm.approve },
      });
      load();
      onDecided?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  return (
    <section className="mt-4">
      {/* Tidak ada pengajuan: cukup satu baris ringkas supaya tidak memanjangkan halaman */}
      {!error && !rows.length ? (
        <div className="flex items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5 shadow-card ring-1 ring-line/60">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-soft text-emerald">
            <Icon name="checkCircle" size={17} />
          </span>
          <p className="min-w-0 flex-1 text-[13px] text-espresso">
            <b>Tidak ada pengajuan</b>
            <span className="text-muted"> pembatalan atau perubahan.</span>
          </p>
          <button
            type="button"
            onClick={load}
            aria-label="Muat ulang pengajuan"
            className="grid size-9 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
          >
            <Icon name="refresh" size={16} />
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-amber/40">
          <header className="bg-gradient-espresso relative isolate overflow-hidden px-4 py-3.5 text-cream sm:px-7 sm:py-4">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-12 -z-10 size-40 rounded-full bg-amber/30 blur-3xl"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="text-base leading-tight text-cream sm:text-xl">
                  Pengajuan pembatalan &amp; perubahan
                </h2>
                {rows.length > 0 && (
                  <span className="bg-gradient-amber grid min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold text-espresso">
                    {rows.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={load}
                aria-label="Muat ulang pengajuan"
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-2.5 text-xs font-semibold text-cream ring-1 ring-white/20 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-amber sm:px-3"
              >
                <Icon name="refresh" size={15} />
                <span className="hidden sm:inline">Muat ulang</span>
              </button>
            </div>
          </header>
          <div className="space-y-2 p-3 sm:p-5">
            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
              >
                <Icon name="alert" size={15} className="mt-px" />
                {error}
              </p>
            )}
            {rows.map((r) => (
              <div
                key={r.request_id}
                className="rounded-2xl border border-line bg-white p-3 text-sm"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${r.request_type === "edit" ? "bg-amber-soft text-amber-deep" : "bg-red-soft text-red"}`}
                  >
                    {r.request_type === "edit" ? "Perubahan" : "Pembatalan"}
                  </span>
                  <span className="bg-gradient-amber rounded-lg px-1.5 py-0.5 text-[11px] font-bold text-espresso">
                    {cartLabel(r.cart_id)}
                  </span>
                </div>
                <p className="mt-1.5 break-words font-semibold text-espresso">
                  {r.detail}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Alasan: {r.reason}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirm({ row: r, approve: false })}
                    className="min-h-11 rounded-xl bg-white px-4 text-sm font-bold text-espresso ring-1 ring-line transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-amber"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirm({ row: r, approve: true })}
                    className="min-h-11 rounded-xl bg-red px-4 text-sm font-bold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red"
                  >
                    Setujui
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {confirm && (
        <Sheet
          onClose={() => !busy && setConfirm(null)}
          label="Konfirmasi keputusan"
        >
          <h2 className="text-2xl text-espresso">
            {confirm.approve
              ? confirm.row.request_type === "edit"
                ? "Setujui perubahan ini?"
                : "Setujui pembatalan ini?"
              : "Tolak pengajuan ini?"}
          </h2>
          <p className="mt-3 text-sm font-bold text-espresso">
            {confirm.row.cart_id}: {confirm.row.detail}
          </p>
          <p className="mt-1 text-sm text-muted">
            Alasan: {confirm.row.reason}
          </p>
          <p className="mt-3 rounded-xl bg-amber-soft p-3 text-sm font-semibold text-amber-deep">
            {confirm.approve
              ? confirm.row.request_type === "edit"
                ? "Transaksi akan diubah sesuai usulan (harga dihitung ulang server) dan dicatat di log audit. Ditolak otomatis bila melebihi stok."
                : "Transaksi akan dihapus dan stok dikembalikan. Tidak bisa dibatalkan dari halaman ini."
              : "Transaksi tetap seperti semula. Keputusan ini tidak bisa diubah dari halaman ini."}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={decide}
            className={`mt-4 h-12 w-full rounded-xl text-base font-bold text-white disabled:opacity-50 ${confirm.approve ? "bg-red" : "bg-espresso"}`}
          >
            {busy
              ? "Menyimpan…"
              : confirm.approve
                ? "Ya, setujui"
                : "Ya, tolak"}
          </button>
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={() => setConfirm(null)}
            className="mt-2 h-12 w-full rounded-xl text-sm font-bold text-muted"
          >
            Kembali
          </button>
        </Sheet>
      )}
    </section>
  );
}
