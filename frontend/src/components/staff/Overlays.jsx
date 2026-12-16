import { useEffect } from "react";
import Icon from "../Icon.jsx";
import { rupiah } from "../../lib/format.js";

export function Banner({ kind, children }) {
  const ok = kind === "success";
  return (
    <div
      role="status"
      className={`anim-drop flex items-start gap-3 rounded-2xl px-4 py-3 text-white shadow-float ${ok ? "bg-emerald" : "bg-red"}`}
    >
      <Icon name={ok ? "checkCircle" : "alert"} size={20} className="mt-0.5" />
      <div className="text-sm font-bold leading-snug">{children}</div>
    </div>
  );
}

/** Bottom-sheet di HP, dialog di tengah di layar lebar. */
export function Sheet({ onClose, label, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <button
        type="button"
        aria-label="Tutup"
        onClick={onClose}
        className="absolute inset-0 bg-espresso/60"
      />
      <div className="anim-sheet pb-safe relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-cream p-4 shadow-float sm:rounded-3xl">
        {children}
      </div>
    </div>
  );
}

export function ReceiptSheet({ tx, onNew }) {
  return (
    <Sheet onClose={onNew} label="Transaksi tersimpan">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Transaksi tersimpan</h2>
      <div className="mt-3 flex items-start gap-3 rounded-2xl border border-emerald/30 bg-emerald-soft p-3.5">
        <Icon name="checkCircle" size={20} className="mt-0.5 text-emerald" />
        <div>
          <div className="text-sm font-bold text-emerald">
            Berhasil! Pesanan tercatat.
          </div>
          <div className="mt-0.5 text-xs text-muted">
            {tx.demo
              ? "Tersimpan di layar ini (server belum tersambung)."
              : "Stok dan omzet sudah diperbarui."}
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-2xl bg-white p-4 shadow-card">
        <div className="text-[11px] font-semibold text-muted">{tx.id}</div>
        <div className="mt-1 text-3xl text-espresso">
          {tx.qty} item <span className="text-amber">•</span> {rupiah(tx.total)}
        </div>
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
          {tx.lines.map((l) => (
            <li key={l.menu_id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate text-espresso">
                {l.qty}× {l.name}
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-espresso">
                {rupiah(l.qty * l.price)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-2 text-xs text-muted">
          <span className="rounded-full bg-sand px-3 py-1 font-bold text-espresso">
            {tx.payment}
          </span>
          {tx.mode === "batch" && (
            <span className="rounded-full bg-amber-soft px-3 py-1 font-bold text-amber-deep">
              Rekap batch
            </span>
          )}
          <span>Tersimpan {tx.time}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onNew}
        autoFocus
        className="bg-gradient-amber mt-4 h-14 w-full rounded-xl text-base font-bold text-white shadow-cta active:scale-[.98]"
      >
        Transaksi Baru
      </button>
    </Sheet>
  );
}

export function LocationDenied({ onRetry, onClose }) {
  return (
    <Sheet onClose={onClose} label="Izin lokasi diperlukan">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Izin lokasi diperlukan</h2>
      <div className="mt-3 flex items-start gap-3 rounded-2xl border border-red/25 bg-red-soft p-3.5">
        <Icon name="alert" size={20} className="mt-0.5 text-red" />
        <div>
          <div className="text-sm font-bold text-red">Aktifkan lokasi dulu</div>
          <div className="mt-0.5 text-xs text-muted">
            Izinkan akses lokasi pada browser sebelum mulai berjualan.
          </div>
        </div>
      </div>
      <div className="mt-3 rounded-2xl bg-white p-4 shadow-card">
        <div className="text-sm font-bold text-espresso">
          Cara mengaktifkan lokasi
        </div>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Buka izin situs di bilah alamat.</li>
          <li>Pilih Lokasi → Izinkan.</li>
          <li>Perbarui GPS browser Anda.</li>
        </ol>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="bg-gradient-amber mt-4 h-14 w-full rounded-xl text-base font-bold text-white shadow-cta active:scale-[.98]"
      >
        Coba Update GPS Lagi
      </button>
    </Sheet>
  );
}
