import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { Sheet } from "../staff/Overlays.jsx";

export default function VoidRequests() {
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
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  return (
    <section className="mb-4 rounded-2xl bg-white p-4 shadow-card">
      <div className="flex justify-between gap-3">
        <h2 className="text-lg text-espresso">
          Pengajuan pembatalan &amp; perubahan
        </h2>
        <button
          type="button"
          onClick={load}
          className="text-sm font-bold text-amber-deep"
        >
          Muat ulang
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red">
          {error}
        </p>
      )}
      {!error && !rows.length && (
        <p className="mt-2 text-sm text-muted">Tidak ada pengajuan.</p>
      )}
      {rows.map((r) => (
        <div
          key={r.request_id}
          className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm"
        >
          <div>
            <span
              className={`mr-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${r.request_type === "edit" ? "bg-amber-soft text-amber-deep" : "bg-red-soft text-red"}`}
            >
              {r.request_type === "edit" ? "Perubahan" : "Pembatalan"}
            </span>
            <b>
              {r.cart_id}: {r.detail}
            </b>
            <div className="text-muted">Alasan: {r.reason}</div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirm({ row: r, approve: false })}
              className="h-10 rounded-xl bg-sand px-4 font-bold"
            >
              Tolak
            </button>
            <button
              type="button"
              onClick={() => setConfirm({ row: r, approve: true })}
              className="h-10 rounded-xl bg-red px-4 font-bold text-white"
            >
              Setujui
            </button>
          </div>
        </div>
      ))}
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
