import { useEffect, useState } from "react";
import Kpi from "../../components/Kpi.jsx";
import Reveal from "../../components/Reveal.jsx";
import CartManager from "../../components/CartManager.jsx";
import StaffAccounts from "../../components/StaffAccounts.jsx";
import Icon from "../../components/Icon.jsx";
import CartAuthToggle from "../../components/admin/CartAuthToggle.jsx";
import { Collapse } from "../../components/admin/formKit.jsx";
import {
  avatarOf,
  badgeStyle,
  initials,
} from "../../components/admin/avatars.js";
import { LoadState, PageHeader, Pill, SegTabs } from "../../components/ui.jsx";
import { useApi, useAutoReload } from "../../lib/useApi.js";
import { EP } from "../../lib/endpoints.js";
import { cartLabel, num, rupiah, tgl } from "../../lib/format.js";

const STATUS = {
  aktif: ["Aktif", "ok"],
  offline: ["Offline", "muted"],
  diblokir: ["Izin dicabut", "bad"],
};
const FILTERS = [
  ["semua", "Semua"],
  ["bertugas", "Aktif"],
  ["tidak", "Tidak aktif"],
];
const dtField =
  "min-h-9 rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-espresso focus-visible:outline-2 focus-visible:outline-amber";

// Status pada kepala gelap kartu: [label, kelas lencana, kelas titik]
const HEAD_STATUS = {
  aktif: ["Aktif", "bg-emerald/20 text-emerald", "bg-emerald animate-pulse"],
  offline: ["Offline", "bg-white/10 text-espresso-muted", "bg-espresso-muted"],
  diblokir: ["Izin dicabut", "bg-red/25 text-white", "bg-red"],
};

function MiniStat({ label, value }) {
  return (
    <div className="min-w-0 rounded-xl bg-cream px-3 py-2">
      <p className="text-[11px] font-semibold text-muted">{label}</p>
      <p className="mt-0.5 truncate font-display text-base leading-tight tabular-nums text-espresso">
        {value}
      </p>
    </div>
  );
}

// Kartu ringkas di HP (±1/3 tinggi sebelumnya) supaya tidak capek scroll;
// di layar lebar kotak omzet/transaksi tampil penuh.
function CartCard({ c, dayLabel, onChanged }) {
  const [open, setOpen] = useState(false);
  const [headLabel, headTone, headDot] =
    HEAD_STATUS[c.status] ?? HEAD_STATUS.offline;
  const isOutlet = c.default_mode === "tetap";
  const pct =
    Math.min(100, Math.round((c.cups_sold_today / c.cup_capacity) * 100)) || 0;
  const hasGps =
    c.current_latitude != null &&
    c.current_longitude != null &&
    Number.isFinite(Number(c.current_latitude)) &&
    Number.isFinite(Number(c.current_longitude));
  const locationText = hasGps
    ? `${Number(c.current_latitude).toFixed(5)}, ${Number(c.current_longitude).toFixed(5)}`
    : (c.location_name ?? "Belum ada lokasi");
  const staffNames = c.staff.length
    ? c.staff.map((s) => s.full_name).join(", ")
    : null;
  const personName = staffNames ?? c.staff_alias ?? "Belum ditentukan";
  const barTone = pct >= 100 ? "bg-red" : "bg-gradient-amber";
  const shiftText = c.shift_label
    ? `Shift ${dayLabel}: ${c.shift_label}`
    : `Tidak ada shift ${dayLabel}`;

  return (
    <section
      className={`flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-card ring-1 transition duration-300 sm:rounded-3xl sm:hover:-translate-y-0.5 sm:hover:shadow-lg motion-reduce:transition-none ${c.status === "diblokir" ? "ring-red/40" : "ring-line/60 hover:ring-amber/40"}`}
    >
      {/* ── Kepala espresso: senada kartu Kelola gerobak & Akun staf ── */}
      <header className="bg-gradient-espresso relative isolate overflow-hidden px-3.5 py-3 text-cream sm:px-5 sm:py-4">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-12 -z-10 size-40 rounded-full bg-amber/30 blur-3xl"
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
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span
              aria-hidden="true"
              style={badgeStyle(c.default_mode)}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)] sm:size-12 sm:rounded-2xl"
            >
              <Icon name={isOutlet ? "store" : "truck"} size={20} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-xl leading-none text-cream sm:text-2xl">
                {cartLabel(c.cart_id)}
              </h2>
              <p className="mt-1 truncate text-[12px] text-espresso-muted sm:mt-1.5 sm:text-[12.5px]">
                {c.cart_name}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ring-1 ring-white/10 ${headTone}`}
          >
            <span className={`size-1.5 rounded-full ${headDot}`} />
            <span className="sr-only">Status: </span>
            {headLabel}
          </span>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3 p-3.5 sm:p-5">
        {/* ── Penjaga, shift & lokasi (satu blok) ── */}
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            style={staffNames ? avatarOf(personName) : undefined}
            className={`grid size-9 shrink-0 place-items-center rounded-xl font-display text-sm shadow-[inset_0_-5px_10px_rgba(0,0,0,0.16)] ${staffNames ? "text-white" : "bg-sand text-muted"}`}
          >
            {staffNames ? initials(personName) : <Icon name="user" size={16} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold leading-tight text-espresso">
              {personName}
              {!staffNames && (
                <span className="ml-1.5 text-[11.5px] font-normal text-muted">
                  · belum ada akun
                </span>
              )}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
              <span
                className={`size-1.5 shrink-0 rounded-full ${c.shift_label ? "bg-emerald" : "bg-line"}`}
              />
              <span className="truncate">{shiftText}</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px]">
              <Icon name="pin" size={12} className="shrink-0 text-amber-deep" />
              <span className="truncate text-espresso">
                <span className="text-muted">
                  {hasGps ? "GPS: " : c.location_live ? "" : "Terakhir: "}
                </span>
                {locationText}
              </span>
            </p>
          </div>
        </div>

        {/* ── Penjualan ── */}
        <div>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-muted">Terjual / kapasitas</span>
            <span className="font-bold tabular-nums text-espresso">
              {num(c.cups_sold_today)}/{num(c.cup_capacity)} cup
              <span className="ml-1.5 font-semibold text-amber-deep">
                {pct}%
              </span>
            </span>
          </div>
          <div
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-amber-soft"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Penjualan ${cartLabel(c.cart_id)}`}
          >
            <div
              className={`${barTone} h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {/* HP: satu baris ringkas. Layar lebar: dua kotak. */}
          <p className="mt-2 text-xs text-muted sm:hidden">
            Omzet{" "}
            <b className="tabular-nums text-espresso">
              {rupiah(c.revenue_today_idr)}
            </b>{" "}
            ·{" "}
            <b className="tabular-nums text-espresso">
              {num(c.transactions_today)}
            </b>{" "}
            transaksi
          </p>
          <div className="mt-3 hidden grid-cols-2 gap-2 sm:grid">
            <MiniStat
              label={`Omzet ${dayLabel}`}
              value={rupiah(c.revenue_today_idr)}
            />
            <MiniStat label="Transaksi" value={num(c.transactions_today)} />
          </div>
        </div>

        {/* ── Izin tampil + detail: satu baris ── */}
        <div className="mt-auto flex items-stretch gap-2">
          <div className="flex min-w-0 flex-1 items-center rounded-xl bg-cream px-3 py-2 ring-1 ring-line/60">
            <CartAuthToggle
              compact
              cartId={c.cart_id}
              name={c.cart_name}
              initial={c.is_authorized}
              onChanged={onChanged}
            />
          </div>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl px-3.5 text-sm font-semibold ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-amber ${open ? "bg-espresso text-cream ring-espresso" : "bg-white text-espresso ring-line hover:bg-sand"}`}
          >
            Detail
            <Icon
              name="chevronDown"
              size={16}
              className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        <Collapse open={open}>
          <dl className="space-y-2 rounded-2xl bg-cream p-3.5 text-xs">
            {[
              [
                "Akun staf",
                c.staff.length
                  ? c.staff
                      .map((s) => `${s.full_name} (${s.user_id})`)
                      .join(", ")
                  : "Belum ada akun",
              ],
              ["Basis", c.home_location_name ?? "—"],
              ["Area", c.area ?? "—"],
              [
                "Transaksi terakhir",
                c.last_transaction_at
                  ? `${tgl(c.last_transaction_at.slice(0, 10))} ${c.last_transaction_at.slice(11, 16)}`
                  : "—",
              ],
              [
                "Posisi GPS terakhir",
                c.last_updated_at
                  ? `${tgl(c.last_updated_at.slice(0, 10))} ${c.last_updated_at.slice(11, 16)}`
                  : "Belum pernah",
              ],
            ].map(([k, v]) => (
              <div
                key={k}
                className="flex justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0"
              >
                <dt className="shrink-0 text-muted">{k}</dt>
                <dd className="text-right font-semibold text-espresso">{v}</dd>
              </div>
            ))}
          </dl>
        </Collapse>
      </div>
    </section>
  );
}

// Status untuk kartu kecil (HP): [label, kelas lencana, kelas titik]
const TILE_STATUS = {
  aktif: ["Aktif", "bg-emerald-soft text-emerald", "bg-emerald animate-pulse"],
  offline: ["Offline", "bg-sand text-muted", "bg-muted/60"],
  diblokir: ["Dicabut", "bg-red-soft text-red", "bg-red"],
};

// Kartu kecil 2 kolom khusus HP. Ketuk untuk membuka laci berisi kartu lengkap.
function CartTile({ c, dayLabel, onOpen }) {
  const [label, tone, dot] = TILE_STATUS[c.status] ?? TILE_STATUS.offline;
  const isOutlet = c.default_mode === "tetap";
  const pct =
    Math.min(100, Math.round((c.cups_sold_today / c.cup_capacity) * 100)) || 0;
  const person = c.staff.length
    ? c.staff.map((s) => s.full_name).join(", ")
    : (c.staff_alias ?? "Belum ditentukan");
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`Buka detail ${cartLabel(c.cart_id)}`}
      className={`flex h-full w-full flex-col rounded-2xl bg-white p-3 text-left shadow-card ring-1 transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-amber motion-reduce:transition-none ${c.status === "aktif" ? "ring-emerald/30" : c.status === "diblokir" ? "ring-red/40" : "ring-line/60"}`}
    >
      <span className="flex items-start justify-between gap-2">
        <span
          aria-hidden="true"
          style={badgeStyle(c.default_mode)}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)]"
        >
          <Icon name={isOutlet ? "store" : "truck"} size={19} />
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${tone}`}
        >
          <span className={`size-1.5 rounded-full ${dot}`} />
          {label}
        </span>
      </span>
      <span className="mt-2.5 block font-display text-xl leading-none text-espresso">
        {cartLabel(c.cart_id)}
      </span>
      <span className="mt-1 block truncate text-[12px] text-muted">
        {person}
      </span>

      <span className="mt-3 block">
        <span className="block h-1.5 overflow-hidden rounded-full bg-amber-soft">
          <span
            className={`block h-full rounded-full ${pct >= 100 ? "bg-red" : "bg-gradient-amber"}`}
            style={{ width: `${pct}%` }}
          />
        </span>
        <span className="mt-1.5 flex items-baseline justify-between text-[11.5px]">
          <span className="font-bold tabular-nums text-espresso">
            {num(c.cups_sold_today)}/{num(c.cup_capacity)} cup
          </span>
          <span className="font-semibold text-amber-deep">{pct}%</span>
        </span>
      </span>

      <span className="mt-auto flex items-center justify-between gap-2 pt-3">
        <span className="min-w-0">
          <span className="block text-[10.5px] text-muted">
            Omzet {dayLabel}
          </span>
          <span className="block truncate text-[12.5px] font-bold tabular-nums text-espresso">
            {rupiah(c.revenue_today_idr)}
          </span>
        </span>
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-sand text-espresso"
        >
          <Icon name="chevronDown" size={15} className="-rotate-90" />
        </span>
      </span>
    </button>
  );
}

// Laci dari bawah (HP): menampilkan kartu lengkap + saklar izin tampil.
function CartSheet({ onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="Tutup"
        onClick={onClose}
        className="absolute inset-0 bg-espresso/50 backdrop-blur-[2px]"
      />
      <div className="anim-rise relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-cream px-3 pb-6 pt-2 shadow-2xl">
        <div className="sticky top-0 z-10 -mx-3 mb-2 flex items-center justify-center bg-cream/95 py-1.5 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="flex h-6 w-24 items-center justify-center focus-visible:outline-2 focus-visible:outline-amber"
          >
            <span className="h-1.5 w-12 rounded-full bg-line" />
          </button>
        </div>
        {children}
        <button
          type="button"
          onClick={onClose}
          className="mt-3 min-h-11 w-full rounded-xl bg-white text-sm font-semibold text-espresso ring-1 ring-line hover:bg-sand focus-visible:outline-2 focus-visible:outline-amber"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}

export default function Fleet() {
  const [date, setDate] = useState("");
  const fleet = useApi(`${EP.fleet}${date ? `?date=${date}` : ""}`);
  useAutoReload(fleet.reload, 20000);
  const [filter, setFilter] = useState("semua");
  const [selected, setSelected] = useState(null);
  const d = fleet.data;

  if (fleet.error && !d) return <LoadState error={fleet.error} />;
  if (!d) return <LoadState />;

  const dayLabel = d.is_today ? "hari ini" : tgl(d.date);
  const carts = d.carts;
  const list = carts.filter(
    (c) =>
      filter === "semua" || (filter === "bertugas") === (c.status === "aktif"),
  );

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        eyebrow="OPERASIONAL / GEROBAK & STAF"
        title="Kelola armada, pantau barista."
        subtitle={`Status armada langsung dari database • performa ${dayLabel}`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Tanggal performa"
              className={dtField}
              value={d.date}
              max={d.today}
              onChange={(e) => setDate(e.target.value)}
            />
            {!d.is_today && (
              <button className={dtField} onClick={() => setDate("")}>
                Hari ini
              </button>
            )}
            {d.latest_data_date && d.latest_data_date !== d.date && (
              <button
                className={dtField}
                onClick={() => setDate(d.latest_data_date)}
              >
                Data terakhir: {tgl(d.latest_data_date, false)}
              </button>
            )}
          </div>
        }
      />

      {fleet.error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
        >
          Data belum diperbarui: {fleet.error}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:grid-cols-3 sm:gap-3">
        <Kpi
          icon="truck"
          label="Total armada"
          value={`${d.totals.carts} Gerobak`}
          hint={`${d.totals.active} aktif sekarang${d.totals.blocked ? `, ${d.totals.blocked} izin dicabut` : ""}`}
          hintClass="text-muted"
        />
        <Kpi
          icon="receipt"
          label={`Transaksi ${dayLabel}`}
          value={num(d.totals.transactions)}
          hint={`${num(carts.filter((c) => c.shifts_today).length)} unit beroperasi`}
          hintClass="text-muted"
        />
        <Kpi
          accent
          icon="coffee"
          label={`Cup terjual ${dayLabel}`}
          value={`${num(d.totals.cups)} Cup`}
          hint={`Omzet ${rupiah(d.totals.revenue)}`}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {d.totals.transactions === 0 && (
        <p
          role="status"
          className="mt-3 rounded-xl bg-amber-soft px-3 py-2 text-xs text-espresso"
        >
          Belum ada transaksi pada {dayLabel}.{" "}
          {d.latest_data_date && (
            <>
              Data terakhir di database: <b>{tgl(d.latest_data_date)}</b> —
              pilih tanggal itu untuk melihat performanya.
            </>
          )}
        </p>
      )}

      <div className="mt-4 md:hidden">
        <SegTabs
          value={filter}
          onChange={setFilter}
          options={FILTERS}
          label="Filter unit"
        />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-4 sm:gap-4 xl:grid-cols-3">
        {list.map((c, index) => (
          <Reveal
            key={c.cart_id}
            repeat
            delay={Math.min(index * 60, 240)}
            className="h-full min-w-0"
          >
            <div className="hidden h-full sm:block">
              <CartCard c={c} dayLabel={dayLabel} onChanged={fleet.reload} />
            </div>
            <div className="h-full sm:hidden">
              <CartTile
                c={c}
                dayLabel={dayLabel}
                onOpen={() => setSelected(c.cart_id)}
              />
            </div>
          </Reveal>
        ))}
      </div>
      {!list.length && (
        <p className="mt-3 rounded-2xl bg-white px-4 py-6 text-center text-sm text-muted ring-1 ring-line/60 md:hidden">
          Tidak ada unit pada filter ini.
        </p>
      )}

      {selected && carts.find((c) => c.cart_id === selected) && (
        <div className="sm:hidden">
          <CartSheet onClose={() => setSelected(null)}>
            <CartCard
              c={carts.find((c) => c.cart_id === selected)}
              dayLabel={dayLabel}
              onChanged={fleet.reload}
            />
          </CartSheet>
        </div>
      )}

      {/* ── Layar lebar: daftar penugasan, senada Kelola gerobak & Akun staf ── */}
      <section className="mt-4 hidden overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/60 md:block">
        <header className="bg-gradient-espresso relative isolate overflow-hidden px-7 py-6 text-cream">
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
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[1.75rem] leading-tight text-cream">
                Daftar unit &amp; penugasan
              </h2>
              <p className="mt-1.5 text-[13px] text-espresso-muted">
                Akun staf, area tugas, dan performa {dayLabel}
              </p>
            </div>
            <SegTabs
              value={filter}
              onChange={setFilter}
              options={FILTERS}
              label="Filter unit"
            />
          </div>
        </header>
        <ul className="space-y-2.5 px-7 pb-6 pt-4">
          {list.map((c) => {
            const [label, tone] = STATUS[c.status] ?? STATUS.offline;
            return (
              <li
                key={c.cart_id}
                className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white p-4 transition-all duration-300 hover:border-amber/40 hover:shadow-card"
              >
                <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
                  <span
                    aria-hidden="true"
                    style={badgeStyle(c.default_mode)}
                    className="grid size-12 shrink-0 place-items-center rounded-2xl font-display text-base text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)]"
                  >
                    {c.default_mode === "tetap" ? (
                      <Icon name="store" size={22} />
                    ) : (
                      cartLabel(c.cart_id)
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-display text-[1.05rem] leading-tight text-espresso">
                        {c.cart_name}
                      </p>
                      <Pill tone={tone} className="shrink-0 py-0.5!">
                        {label}
                      </Pill>
                    </div>
                    <p className="mt-1 truncate text-[12px] text-muted">
                      {c.staff.length
                        ? c.staff
                            .map((s) => `${s.full_name} @${s.username}`)
                            .join(", ")
                        : `Alias: ${c.staff_alias} (belum ada akun)`}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
                      <Icon name="pin" size={12} className="shrink-0" />
                      <span className="truncate">{c.area ?? "—"}</span>
                    </p>
                  </div>
                </div>
                <div className="w-36 rounded-xl bg-cream px-3 py-2">
                  <p className="text-[13px] font-bold tabular-nums text-espresso">
                    {num(c.cups_sold_today)} cup
                  </p>
                  <p className="text-[11px] tabular-nums text-muted">
                    {rupiah(c.revenue_today_idr)}
                  </p>
                </div>
                <CartAuthToggle
                  cartId={c.cart_id}
                  name={c.cart_name}
                  initial={c.is_authorized}
                  onChanged={fleet.reload}
                />
              </li>
            );
          })}
        </ul>
        {!list.length && (
          <p className="px-7 pb-8 text-center text-sm text-muted">
            Tidak ada unit pada filter ini.
          </p>
        )}
      </section>

      <CartManager carts={carts} onChanged={fleet.reload} />

      <StaffAccounts carts={carts} onChanged={fleet.reload} />
    </div>
  );
}
