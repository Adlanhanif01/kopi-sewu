import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useApi } from "../../lib/useApi.js";
import { useFilters } from "../../lib/filters.jsx";
import { EP } from "../../lib/endpoints.js";

const rp = (v) => `Rp ${Math.abs(v ?? 0).toLocaleString("id-ID")}`;
const gap = (v, f, more, less) =>
  v == null
    ? "belum diisi"
    : v === 0
      ? "pas"
      : `${f(Math.abs(v))} ${v > 0 ? more : less}`;

function List() {
  const f = useFilters();
  const { data, error, loading } = useApi(
    `${EP.reconciliation}?${f.qs({ status: "selisih_tinggi", sort: "cup_diff", limit: 50 })}`,
  );
  if (error) return <p className="text-red">{error}</p>;
  if (loading) return <p>Memuat…</p>;
  if (!data?.shift_details.length)
    return <p>Semua catatan shift cocok pada periode ini.</p>;
  return (
    <ul className="space-y-3">
      {data.shift_details.map((s) => (
        <li key={s.shift_id} className="rounded-2xl bg-white p-4">
          <b>{s.cart_name}</b>
          <p className="text-sm text-muted">
            {s.shift_date}, {s.start_hm}–{s.end_hm ?? "…"}
          </p>
          <p className="mt-2 text-sm">
            Dibawa {s.cup_dibawa}, sisa {s.cup_sisa}, jadi keluar{" "}
            {s.cup_terpakai_fisik} cup. Tercatat di kasir{" "}
            {s.cup_tercatat_sistem}.
          </p>
          <p className="mt-1 text-sm font-bold text-red">
            Cup:{" "}
            {gap(
              s.selisih_cup,
              (n) => `${n} cup`,
              "keluar tanpa tercatat",
              "tercatat melebihi stok keluar",
            )}
            <br />
            Tunai: {gap(s.selisih_tunai_idr, rp, "lebih", "kurang")}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Kartu KPI yang membesar menjadi panel (shared element) dan mengecil saat ditutup (exit). */
export default function ShiftPanel({ children }) {
  const [open, setOpen] = useState(false);
  const toggle = (v) =>
    document.startViewTransition
      ? document.startViewTransition(() => flushSync(() => setOpen(v)))
      : setOpen(v);
  return (
    <div
      role="button"
      tabIndex={0}
      className="min-w-0 cursor-pointer [&>*]:h-full"
      style={{ viewTransitionName: open ? "none" : "shift" }}
      onClick={(e) => !open && !e.target.closest("button") && toggle(true)}
      onKeyDown={(e) => e.key === "Enter" && !open && toggle(true)}
    >
      {children}
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-stretch lg:justify-end"
            onClick={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) toggle(false);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") toggle(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label="Shift yang perlu dicek"
              style={{ viewTransitionName: "shift" }}
              className="pb-safe max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl bg-cream p-4 text-dark lg:max-h-none lg:w-[440px] lg:rounded-none lg:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-bold">Shift yang perlu dicek</h2>
                <button
                  autoFocus
                  className="min-h-11 rounded-xl bg-white px-4"
                  onClick={() => toggle(false)}
                >
                  Tutup
                </button>
              </div>
              <p className="my-3 text-sm">
                Satu shift adalah satu sesi jualan. Masuk daftar ini jika
                selisihnya 3 cup atau lebih, atau uang tunai beda lebih dari Rp
                30.000.
              </p>
              <List />
            </section>
          </div>,
          document.body,
        )}
    </div>
  );
}
