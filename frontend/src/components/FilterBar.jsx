import { PRESETS, useFilters } from "../lib/filters.jsx";
import { SegTabs } from "./ui.jsx";

const field =
  "min-h-9 rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-espresso focus-visible:outline-2 focus-visible:outline-amber";

/** Filter periode + gerobak (konteks bersama). `noCart` menyembunyikan pilihan gerobak. */
export default function FilterBar({ noCart = false }) {
  const f = useFilters();
  if (!f.range) return null;
  return (
    <div
      className="mt-4 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl bg-white p-2.5 shadow-card ring-1 ring-line/60"
      role="search"
      aria-label="Filter periode"
    >
      <div className="w-full min-w-0 sm:w-auto">
        <SegTabs
          value={f.preset}
          onChange={f.setPreset}
          label="Periode"
          options={PRESETS}
          stack
          className="w-full sm:w-auto"
        />
      </div>
      <div className="flex w-full items-center gap-1.5 text-xs text-muted sm:w-auto">
        <input
          type="date"
          aria-label="Tanggal mulai"
          className={`${field} min-w-0 flex-1 sm:flex-none`}
          value={f.start}
          min={f.range.min}
          max={f.end || f.range.max}
          onChange={(e) => e.target.value && f.setCustom(e.target.value, f.end)}
        />
        <span aria-hidden>–</span>
        <input
          type="date"
          aria-label="Tanggal akhir"
          className={`${field} min-w-0 flex-1 sm:flex-none`}
          value={f.end}
          min={f.start || f.range.min}
          max={f.range.max}
          onChange={(e) =>
            e.target.value && f.setCustom(f.start, e.target.value)
          }
        />
      </div>
      {!noCart && (
        <select
          aria-label="Gerobak"
          className={`${field} w-full sm:ml-auto sm:w-auto`}
          value={f.cart}
          onChange={(e) => f.setCart(e.target.value)}
        >
          <option value="ALL">Semua gerobak</option>
          {f.carts.map((c) => (
            <option key={c.cart_id} value={c.cart_id}>
              {c.cart_name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
