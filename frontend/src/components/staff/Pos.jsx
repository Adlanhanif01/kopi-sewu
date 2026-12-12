import Icon from "../Icon.jsx";
import MenuImage from "./MenuImage.jsx";
import { CATEGORIES } from "../../lib/staffData.js";
import { rupiah } from "../../lib/format.js";

export function ModeTabs({ mode, onMode }) {
  const tabs = [
    ["satuan", "Kasir Cepat"],
    ["batch", "Rekap Batch"],
  ];
  return (
    <div
      role="tablist"
      className="grid grid-cols-2 gap-1 rounded-xl bg-sand p-1"
    >
      {tabs.map(([v, label]) => (
        <button
          key={v}
          role="tab"
          type="button"
          aria-selected={mode === v}
          onClick={() => onMode(v)}
          className={`h-11 rounded-lg text-sm font-bold transition-all focus-visible:outline-2 focus-visible:outline-amber ${
            mode === v ? "bg-espresso text-cream shadow-card" : "text-muted"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function CategoryChips({ value, onChange }) {
  return (
    <div
      className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1"
      role="tablist"
      aria-label="Kategori menu"
    >
      {CATEGORIES.map((c) => (
        <button
          key={c}
          role="tab"
          type="button"
          aria-selected={value === c}
          onClick={() => onChange(c)}
          className={`h-10 shrink-0 rounded-full border-2 px-4 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-amber ${
            value === c
              ? "border-espresso bg-espresso text-cream"
              : "border-line bg-white text-muted"
          }`}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

function Stepper({ name, n, onStep, full }) {
  if (n === 0)
    return (
      <button
        type="button"
        aria-label={`Tambah ${name}`}
        disabled={full}
        onClick={() => onStep(1)}
        className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-amber/40 text-sm font-bold text-amber-deep transition hover:bg-amber-soft active:scale-95 disabled:border-line disabled:text-muted disabled:opacity-60"
      >
        {full ? (
          "Habis"
        ) : (
          <>
            <Icon name="plus" size={16} strokeWidth={2.4} /> Tambah
          </>
        )}
      </button>
    );
  return (
    <div className="mt-2 flex h-11 items-center justify-between">
      <button
        type="button"
        aria-label={`Kurangi ${name}`}
        onClick={() => onStep(-1)}
        className="grid size-11 place-items-center rounded-xl bg-sand text-espresso active:scale-95"
      >
        <Icon name="minus" size={20} strokeWidth={2.4} />
      </button>
      <span
        className="text-lg font-extrabold tabular-nums text-espresso"
        aria-live="polite"
      >
        {n}
      </span>
      <button
        type="button"
        aria-label={`Tambah ${name}`}
        disabled={full}
        onClick={() => onStep(1)}
        className="grid size-11 place-items-center rounded-xl bg-amber text-white active:scale-95 disabled:opacity-35"
      >
        <Icon name="plus" size={20} strokeWidth={2.4} />
      </button>
    </div>
  );
}

/** Peringatan stok habis: tampil di atas menu supaya kartu yang redup tidak terlihat seperti rusak. */
export function StockNotice({ stok, shift }) {
  if (!stok) return null;
  const out = [];
  if (stok.cup_sisa <= 0) out.push("cup");
  if (stok.botol_sisa <= 0 && (shift?.botol_dibawa ?? 0) > 0) out.push("botol");
  if (!out.length) return null;
  return (
    <div
      role="status"
      className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber/30 bg-amber-soft p-3 text-[13px] font-semibold leading-snug text-amber-deep"
    >
      <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
      <p>
        Stok {out.join(" dan ")} bawaan sudah habis. Menu {out.join(" / ")}{" "}
        tidak bisa ditambahkan lagi.
      </p>
    </div>
  );
}

export function MenuGrid({ items, qty, onStep, room }) {
  if (!items.length)
    return (
      <p className="mt-4 rounded-xl bg-cream p-4 text-center text-sm text-muted">
        Tidak ada menu di kategori ini.
      </p>
    );
  return (
    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
      {items.map((m) => {
        const n = qty[m.menu_id] ?? 0;
        const off = m.is_available === false;
        const full = off || room(m.unit_type) <= 0;
        const soldOut = full && n === 0;
        return (
          <div
            key={m.menu_id}
            className={`flex flex-col rounded-2xl border-2 p-2 transition-colors ${
              n > 0
                ? "border-amber bg-amber-soft/50"
                : soldOut
                  ? "border-line bg-cream/60"
                  : "border-line bg-white hover:border-amber/50"
            }`}
          >
            <button
              type="button"
              disabled={full}
              onClick={() => onStep(m.menu_id, 1)}
              aria-label={`Tambah ${m.menu_name}`}
              className="relative block overflow-hidden rounded-xl text-left active:scale-[.98] disabled:cursor-not-allowed"
            >
              <div className={soldOut ? "opacity-50 grayscale" : ""}>
                <MenuImage
                  name={m.menu_name}
                  category={m.category}
                  src={m.image_url}
                />
              </div>
              {soldOut && (
                <span className="absolute inset-0 grid place-items-center">
                  <span className="rounded-full bg-espresso/85 px-3 py-1 text-[11px] font-bold text-white">
                    {off ? "Tidak tersedia" : "Stok habis"}
                  </span>
                </span>
              )}
            </button>
            <div className="mt-2 flex-1 px-0.5">
              <div
                className={`line-clamp-2 text-sm font-bold leading-tight ${soldOut ? "text-muted" : "text-espresso"}`}
              >
                {m.menu_name}
              </div>
              <div
                className={`mt-0.5 text-[13px] font-bold ${soldOut ? "text-muted" : "text-amber-deep"}`}
              >
                {rupiah(m.price)}
                <span className="font-medium text-muted"> /{m.unit_type}</span>
              </div>
            </div>
            <Stepper
              name={m.menu_name}
              n={n}
              full={full}
              onStep={(d) => onStep(m.menu_id, d)}
            />
          </div>
        );
      })}
    </div>
  );
}

export function PaymentPicker({ value, onChange, compact = false }) {
  const opts = [
    ["Tunai", "banknote"],
    ["QRIS", "qr"],
  ];
  return (
    <div className={compact ? "" : "mt-4"}>
      {!compact && (
        <div className="mb-1.5 px-0.5 text-xs font-semibold text-muted">
          Metode pembayaran
        </div>
      )}
      <div
        role="radiogroup"
        aria-label="Metode pembayaran"
        className="grid grid-cols-2 gap-2"
      >
        {opts.map(([v, icon]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`flex h-11 items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-amber ${
              value === v
                ? "border-amber bg-amber-soft text-amber-deep"
                : "border-line bg-white text-muted"
            }`}
          >
            <Icon name={value === v ? "check" : icon} size={16} />
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Panel pesanan di layar lebar: isi keranjang, pembayaran, dan tombol simpan. */
export function OrderPanel({
  lines,
  total,
  totalQty,
  payment,
  onPayment,
  onSave,
  saving,
  disabled,
  batch,
}) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-card">
      <h2 className="text-lg text-espresso">
        {batch ? "Rekap batch" : "Pesanan"}
      </h2>
      {lines.length ? (
        <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto text-sm">
          {lines.map((l) => (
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
      ) : (
        <p className="mt-2 text-sm text-muted">
          Pilih menu untuk mulai mencatat.
        </p>
      )}
      <div className="my-3 flex items-baseline justify-between border-t border-line pt-3">
        <span className="text-sm font-semibold text-muted">
          {totalQty} item
        </span>
        <span className="text-2xl font-extrabold tabular-nums text-espresso">
          {rupiah(total)}
        </span>
      </div>
      <PaymentPicker compact value={payment} onChange={onPayment} />
      <button
        type="button"
        onClick={onSave}
        disabled={disabled}
        className="bg-gradient-amber mt-3 h-12 w-full rounded-xl text-base font-bold text-white shadow-cta active:scale-[.98] disabled:opacity-50"
      >
        {saving ? "Menyimpan…" : "Simpan Transaksi"}
      </button>
    </section>
  );
}

/** Rekap Batch: satu baris per menu, isi jumlah (cup/botol) yang terjual. */
export function BatchList({ items, qty, onSet, room }) {
  return (
    <div className="mt-3">
      <p className="rounded-xl bg-amber-soft px-3 py-2.5 text-xs font-medium text-amber-deep">
        Untuk rekap penjualan offline atau transaksi yang terlewat saat sinyal
        hilang. Isi jumlah per menu.
      </p>
      <ul className="mt-3 space-y-2">
        {items.map((m) => {
          const n = qty[m.menu_id] ?? 0;
          const full = m.is_available === false || room(m.unit_type) <= 0;
          return (
            <li
              key={m.menu_id}
              className={`flex items-center gap-3 rounded-2xl border-2 p-2 transition-colors ${
                n > 0 ? "border-amber bg-amber-soft" : "border-line bg-cream"
              }`}
            >
              <MenuImage
                name={m.menu_name}
                category={m.category}
                src={m.image_url}
                className="!aspect-square !w-14 shrink-0 rounded-xl xs:!w-16"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-bold text-espresso">
                  {m.menu_name}
                </div>
                <div className="text-xs font-medium text-muted">
                  {rupiah(m.price)} / {m.unit_type}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label={`Kurangi ${m.menu_name}`}
                  disabled={n === 0}
                  onClick={() => onSet(m.menu_id, n - 1)}
                  className="grid size-10 place-items-center rounded-lg bg-sand text-espresso active:scale-95 disabled:opacity-40"
                >
                  <Icon name="minus" size={18} strokeWidth={2.4} />
                </button>
                <input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  aria-label={`Jumlah ${m.menu_name}`}
                  value={n === 0 ? "" : n}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) =>
                    onSet(
                      m.menu_id,
                      Number(e.target.value.replace(/\D/g, "").slice(0, 3)),
                    )
                  }
                  className="h-10 w-12 rounded-lg border-2 border-line bg-white text-center text-base font-extrabold tabular-nums text-espresso outline-none focus:border-amber xs:w-14"
                />
                <button
                  type="button"
                  aria-label={`Tambah ${m.menu_name}`}
                  disabled={full}
                  onClick={() => onSet(m.menu_id, n + 1)}
                  className="grid size-10 place-items-center rounded-lg bg-amber text-white active:scale-95 disabled:opacity-35"
                >
                  <Icon name="plus" size={18} strokeWidth={2.4} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
