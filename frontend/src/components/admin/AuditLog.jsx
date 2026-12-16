import Icon from "../Icon.jsx";
import { EmptyState } from "./bits.jsx";
import { Pill } from "../ui.jsx";
import { useApi } from "../../lib/useApi.js";
import { EP } from "../../lib/endpoints.js";
import { cartLabel, num, rupiah, tgl } from "../../lib/format.js";

/** Ubah catatan teknis (sebelum/sesudah) menjadi kalimat biasa untuk pemilik. */
function describe(r) {
  const b = r.before ?? {};
  const a = r.after ?? {};
  const item = `${num(b.qty ?? 0)} ${b.menu_name ?? "menu"}`;
  if (r.action === "delete")
    return `Menghapus transaksi: ${item} (${rupiah(b.total_price ?? 0)}).`;
  const parts = [];
  if (a.menu_name && a.menu_name !== b.menu_name)
    parts.push(`menu ${b.menu_name} → ${a.menu_name}`);
  if (a.qty != null && a.qty !== b.qty)
    parts.push(`jumlah ${num(b.qty)} → ${num(a.qty)}`);
  if (a.payment_method && a.payment_method !== b.payment_method)
    parts.push(`pembayaran ${b.payment_method} → ${a.payment_method}`);
  if (a.total_price != null && a.total_price !== b.total_price)
    parts.push(`total ${rupiah(b.total_price)} → ${rupiah(a.total_price)}`);
  return parts.length
    ? `Mengubah ${parts.join(", ")}.`
    : "Menyimpan ulang transaksi tanpa perubahan angka.";
}

/**
 * Riwayat koreksi dari kasir (ubah/hapus). Staf hanya boleh mengoreksi transaksi hari ini selama shift
 * masih berjalan; di sini pemilik bisa melihat siapa mengubah apa.
 */
export default function AuditLog() {
  const res = useApi(`${EP.transactionsAudit}?limit=15`);
  const d = res.data;
  return (
    <section className="mt-4 overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/60">
      <header className="bg-gradient-espresso relative isolate overflow-hidden px-4 pb-4 pt-4 text-cream sm:px-7 sm:pb-5 sm:pt-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-amber/30 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.12]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(250,246,240,.9) 1px, transparent 1.4px)",
            backgroundSize: "18px 18px",
          }}
        />
        <h2 className="text-2xl leading-tight text-cream sm:text-[1.75rem]">
          Koreksi transaksi oleh staf
        </h2>
        <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-espresso-muted">
          Kasir boleh mengubah atau menghapus transaksi hari ini selama shift
          berjalan. Semua koreksi tercatat di sini.
        </p>
      </header>
      <div className="px-3 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-4">
        {res.error ? (
          <p
            role="alert"
            className="rounded-2xl bg-red-soft p-3 text-sm text-red"
          >
            Riwayat koreksi belum bisa dimuat: {res.error}
          </p>
        ) : !d ? (
          <div
            className="h-24 animate-pulse rounded-2xl bg-black/5"
            aria-busy="true"
            aria-label="Memuat riwayat koreksi"
          />
        ) : !d.available ? (
          <EmptyState>
            Riwayat koreksi belum aktif. Jalankan migrasi database
            001_staff_transaction_lock.sql.
          </EmptyState>
        ) : !d.rows.length ? (
          <EmptyState>
            Belum ada transaksi yang diubah atau dihapus. Semua catatan kasir
            masih asli.
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {d.rows.map((r) => (
              <li
                key={r.audit_id}
                className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3"
              >
                <span
                  className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${r.action === "delete" ? "bg-red-soft text-red" : "bg-amber-soft text-amber-deep"}`}
                >
                  <Icon
                    name={r.action === "delete" ? "alert" : "refresh"}
                    size={16}
                  />
                </span>
                <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
                  <p className="text-espresso">
                    <b>{r.actor_name ?? "Staf"}</b>
                    {r.cart_id && (
                      <span className="text-muted">
                        {" "}
                        · {cartLabel(r.cart_id)}
                      </span>
                    )}
                  </p>
                  <p className="text-espresso">{describe(r)}</p>
                  <p className="mt-1 break-all text-[11px] text-muted">
                    {tgl(r.at.slice(0, 10))} {r.at.slice(11, 16)} WIB ·{" "}
                    {r.transaction_id}
                  </p>
                </div>
                <Pill tone={r.action === "delete" ? "bad" : "warn"}>
                  {r.action === "delete" ? "Dihapus" : "Diubah"}
                </Pill>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
