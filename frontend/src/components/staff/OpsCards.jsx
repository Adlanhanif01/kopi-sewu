import { useEffect, useState } from "react";
import Switch from "../Switch.jsx";
import Halus from "../Halus.jsx";
import Icon from "../Icon.jsx";

function Stock({ label, left, brought }) {
  const pct = brought > 0 ? Math.round((left / brought) * 100) : 0;
  const empty = brought > 0 && left === 0;
  const low = !empty && brought > 0 && pct <= 20;
  return (
    <div className="min-w-0 rounded-xl bg-white/[.06] p-2.5 lg:bg-transparent lg:p-0">
      <div className="flex items-baseline gap-1.5">
        <span
          className={`text-3xl font-extrabold tabular-nums leading-none lg:text-4xl ${empty ? "text-amber" : "text-cream"}`}
        >
          <Halus>{left}</Halus>
        </span>
        <span className="truncate text-[11px] font-semibold text-espresso-muted lg:text-xs">
          / {brought} {label}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-espresso-line lg:h-2">
        <div
          className={`h-full rounded-full transition-all ${low || empty ? "bg-red" : "bg-amber"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {(empty || low) && (
        <p
          className={`mt-1 text-[11px] font-bold ${empty ? "text-amber" : "text-espresso-muted"}`}
        >
          {empty ? "Habis" : "Hampir habis"}
        </p>
      )}
    </div>
  );
}

/** Status jualan, sisa stok bawaan, dan ringkasan shift dalam satu kartu.
 *  Di HP dibuat ringkas (tombol di pojok atas) supaya menu cepat terlihat. */
export function ShiftPanel({
  active,
  shift,
  invalid,
  omzet,
  count,
  last,
  onStart,
  onEnd,
  blocked = false,
}) {
  const stok = shift?.stok;
  const showBottles = (shift?.botol_dibawa ?? 0) > 0;
  const btnBase =
    "rounded-xl text-sm font-bold active:scale-[.98] focus-visible:outline-2 focus-visible:outline-amber";
  const startOff = !active && blocked;
  const btnTone = active
    ? "border border-espresso-line bg-espresso-raised text-cream hover:border-amber"
    : startOff
      ? "bg-espresso-raised text-espresso-muted opacity-70"
      : "bg-gradient-amber text-white shadow-cta";
  return (
    <section
      className={`bg-gradient-espresso rounded-2xl border-2 p-3.5 text-cream shadow-card lg:p-4 ${invalid ? "border-red" : "border-transparent"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-base font-bold">
            <span
              className={`size-2.5 shrink-0 rounded-full ${active ? "animate-pulse bg-emerald" : "bg-espresso-muted/50"}`}
            />
            {active ? "Sedang jualan" : "Belum mulai jualan"}
          </div>
          <p
            className={`mt-1 text-xs leading-snug text-espresso-muted ${active ? "hidden sm:block" : ""}`}
          >
            {active
              ? `Tampil di peta pelanggan${shift ? ` · mode ${shift.mode_operasi}` : ""}`
              : "Mulai shift untuk mencatat penjualan."}
          </p>
        </div>
        <button
          type="button"
          onClick={active ? onEnd : onStart}
          disabled={startOff}
          className={`${btnBase} ${btnTone} h-10 shrink-0 px-3.5 lg:hidden`}
        >
          {active ? "Selesai" : "Mulai shift"}
        </button>
      </div>

      {stok && (
        <>
          <p className="mt-2.5 text-xs font-semibold text-espresso-muted lg:mt-4">
            Sisa stok
          </p>
          <div
            className={`mt-1.5 grid gap-2.5 lg:mt-1 lg:gap-4 ${showBottles ? "grid-cols-2" : "grid-cols-1"}`}
          >
            <Stock
              label="cup"
              left={stok.cup_sisa}
              brought={shift.cup_dibawa}
            />
            {showBottles && (
              <Stock
                label="botol"
                left={stok.botol_sisa}
                brought={shift.botol_dibawa ?? 0}
              />
            )}
          </div>
        </>
      )}

      {active && (
        <div className="mt-3 flex items-end justify-between gap-3 border-t border-espresso-line pt-3 lg:mt-4">
          <div className="min-w-0">
            <div className="text-xs text-espresso-muted">Omzet shift</div>
            <div className="truncate text-lg font-extrabold tabular-nums">
              <Halus>{omzet}</Halus>
            </div>
          </div>
          <div className="shrink-0 text-right text-xs text-espresso-muted">
            {count > 0
              ? `${count} transaksi, terakhir ${last}`
              : "Belum ada transaksi"}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={active ? onEnd : onStart}
        disabled={startOff}
        className={`${btnBase} ${btnTone} mt-4 hidden h-12 w-full lg:block`}
      >
        {active ? "Selesaikan shift" : "Mulai shift"}
      </button>
    </section>
  );
}

export function BlockedNotice({ active }) {
  return (
    <div
      role="alert"
      className="mb-3 flex items-start gap-3 rounded-2xl border border-red/30 bg-red-soft p-4 text-red"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white shadow-card">
        <Icon name="lock" size={18} />
      </span>
      <div className="min-w-0 text-sm">
        <p className="text-base font-extrabold">Anda tidak dapat berjualan</p>
        <p className="mt-1 font-semibold leading-snug">
          Izin berjualan gerobak ini dicabut admin. Mulai shift dan pencatatan
          transaksi baru dinonaktifkan
          {active
            ? ", tetapi shift yang sedang berjalan masih bisa diselesaikan"
            : ""}
          .
        </p>
        <p className="mt-1 font-semibold leading-snug">
          Jika keberatan, hubungi pemilik atau admin.
        </p>
      </div>
    </div>
  );
}

/** Update lokasi berjualan: diletakkan di atas katalog menu. */
export function LocationCard({
  fixedLocation,
  locationName,
  gps,
  onUpdateGps,
  canToggle = false,
  liveOn = true,
  onLiveChange,
}) {
  // Detak 1 detik agar "x detik lalu" terus berjalan.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ago = gps.at ? Math.max(0, Math.round((nowMs - gps.at) / 1000)) : null;
  const paused = canToggle && !liveOn;
  const gpsText = paused
    ? "Live dimatikan, posisi tidak diperbarui"
    : {
        idle: "Koordinat belum diperbarui",
        loading: "Mencari sinyal GPS…",
        ok: `${ago === null ? `Koordinat diperbarui: ${gps.time}` : `Terkirim ${ago < 60 ? `${ago} detik` : `${Math.floor(ago / 60)} menit`} lalu`}${gps.accuracy ? ` · ±${gps.accuracy} m` : ""}`,
        weak: `Sinyal GPS lemah${gps.accuracy ? ` (±${gps.accuracy} m)` : ""}, cari tempat terbuka`,
        blocked: "Lokasi disembunyikan dari peta oleh admin",
        closed: "Lewat jam closing, lokasi tidak dibagikan",
        denied: "Izin lokasi ditolak",
        error: "GPS gagal, coba lagi",
      }[gps.state];
  const dot = paused
    ? "bg-black/25"
    : gps.state === "ok"
      ? "bg-emerald"
      : gps.state === "weak"
        ? "bg-amber"
        : gps.state === "loading"
          ? "bg-amber animate-pulse"
          : gps.state === "idle"
            ? "bg-black/25"
            : "bg-red";

  return (
    <section className="rounded-2xl bg-white p-3.5 shadow-card sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-espresso">
            <span className="grid size-7 place-items-center rounded-lg bg-amber-soft text-amber-deep">
              <Icon name="pin" size={16} />
            </span>
            Lokasi Berjualan
          </div>
          {fixedLocation ? (
            <>
              <p className="mt-1.5 text-sm font-bold text-espresso">
                {locationName || "Lokasi outlet belum diatur"}
              </p>
              <p className="text-[11px] font-medium text-muted">
                Outlet tetap · lokasi dari database
              </p>
            </>
          ) : (
            <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-muted">
              <span className={`size-1.5 shrink-0 rounded-full ${dot}`} />
              {gpsText}
            </p>
          )}
        </div>
        {!fixedLocation && canToggle && (
          <div className="flex shrink-0 items-center justify-between gap-3 text-sm font-bold text-espresso">
            Lokasi live
            <Switch on={liveOn} onChange={onLiveChange} label="Lokasi live" />
          </div>
        )}
        {!fixedLocation && !canToggle && (
          <button
            type="button"
            onClick={onUpdateGps}
            disabled={gps.state === "loading"}
            className="flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-amber/30 bg-amber-soft px-4 text-sm font-bold text-amber-deep transition active:scale-[.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-amber sm:w-auto"
          >
            <Icon name="navigation" size={16} />
            {gps.state === "loading"
              ? "Mencari lokasi…"
              : "Aktifkan / perbarui GPS"}
          </button>
        )}
      </div>
    </section>
  );
}
