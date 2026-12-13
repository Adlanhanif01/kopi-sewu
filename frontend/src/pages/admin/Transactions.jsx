import { useEffect, useState } from "react";
import Kpi from "../../components/Kpi.jsx";
import Icon from "../../components/Icon.jsx";
import { EmptyState } from "../../components/admin/bits.jsx";
import MonthCompare from "../../components/admin/MonthCompare.jsx";
import AuditLog from "../../components/admin/AuditLog.jsx";
import VoidRequests from "../../components/admin/VoidRequests.jsx";
import { badgeStyle } from "../../components/admin/avatars.js";
import { HowToRead, Term } from "../../components/admin/Hint.jsx";
import { LoadState, PageHeader, Pill } from "../../components/ui.jsx";
import { API_BASE, getToken } from "../../lib/api.js";
import { useApi } from "../../lib/useApi.js";
import { useFilters } from "../../lib/filters.jsx";
import { EP } from "../../lib/endpoints.js";
import { cartLabel, num, rupiah, tgl } from "../../lib/format.js";

const fld =
  "min-h-11 w-full min-w-0 rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-espresso transition focus:border-amber focus:outline-none focus:ring-4 focus:ring-amber/15 sm:min-h-10";
const PAY_TONE = { QRIS: "dark", Tunai: "ok", "Tidak Diketahui": "warn" };
const EMPTY = {
  start_date: "",
  end_date: "",
  cart_id: "",
  payment_method: "",
  category: "",
  order_type: "",
  q: "",
};

function TxCard({ r, showDate }) {
  const outlet = r.cart_id === "CRT-00";
  return (
    <li
      title={r.transaction_id}
      className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3 transition-all duration-300 hover:border-amber/40 hover:shadow-card sm:items-center sm:gap-4 sm:p-4"
    >
      <span
        aria-hidden="true"
        style={badgeStyle(outlet ? "tetap" : "mangkal")}
        className="grid size-12 shrink-0 place-items-center rounded-2xl font-display text-base text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)]"
      >
        {outlet ? <Icon name="store" size={22} /> : cartLabel(r.cart_id)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3 sm:items-center">
          <div className="min-w-0">
            <p className="break-words font-display text-[1.05rem] leading-tight text-espresso">
              {r.menu_name}
              <span className="ml-1.5 font-sans text-sm font-semibold text-muted">
                ×{num(r.qty)}
              </span>
            </p>
            <p className="mt-1 text-[12px] text-muted">
              <span className="sr-only">{cartLabel(r.cart_id)} · </span>
              {r.staff} ·{" "}
              <span className="tabular-nums">
                {showDate && `${tgl(r.timestamp.slice(0, 10), false)} `}
                {r.timestamp.slice(11, 16)}
              </span>
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-base tabular-nums text-espresso sm:text-lg">
              {rupiah(r.total_price)}
            </p>
            <p className="text-[11px] tabular-nums text-muted">
              @ {rupiah(r.unit_price)}
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Pill tone={PAY_TONE[r.payment_method]}>{r.payment_method}</Pill>
          {r.edited && <Pill tone="warn">Diubah</Pill>}
          {r.order_type === "bulk_order" && <Pill tone="warn">Bulk</Pill>}
          <span className="hidden min-w-0 items-center gap-1.5 rounded-full bg-sand px-2.5 py-1 text-xs font-semibold text-espresso sm:inline-flex">
            <Icon name="pin" size={13} className="shrink-0 text-muted" />
            <span className="truncate">{r.location_name}</span>
          </span>
          <span className="ml-auto hidden text-[11px] tabular-nums text-muted sm:inline">
            {r.transaction_id}
          </span>
        </div>
      </div>
    </li>
  );
}

/** Daftar transaksi; bila diurutkan menurut waktu, dikelompokkan per tanggal. */
function TxList({ rows, byDay, loading }) {
  const groups = [];
  for (const r of rows) {
    const day = byDay ? r.timestamp.slice(0, 10) : "";
    if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
    groups.at(-1).items.push(r);
  }
  return (
    <div className={`space-y-4 ${loading ? "opacity-60" : ""}`}>
      {groups.map((g) => (
        <section key={g.day || "semua"}>
          {g.day && (
            <h3 className="mb-2 flex items-center gap-3 text-sm text-espresso">
              {tgl(g.day)}
              <span aria-hidden="true" className="h-px flex-1 bg-line" />
            </h3>
          )}
          <ul className="space-y-2.5">
            {g.items.map((r) => (
              <TxCard key={r.transaction_id} r={r} showDate={!byDay} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function Transactions() {
  const info = useFilters();
  const [flt, setFlt] = useState(EMPTY);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("newest");
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // pencarian teks ditunda 350 ms agar tidak memanggil API di setiap ketukan
  useEffect(() => {
    const t = setTimeout(() => {
      setFlt((f) => (f.q === q ? f : { ...f, q }));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const params = (extra = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...flt, sort, ...extra }))
      if (v) p.set(k, v);
    return p.toString();
  };
  const res = useApi(`${EP.transactions}?${params({ page, limit: 25 })}`);
  const spreadsheet = useApi(EP.spreadsheet);
  const set = (k) => (e) => {
    setFlt((f) => ({ ...f, [k]: e.target.value }));
    setPage(1);
  };

  const exportCsv = async () => {
    setExporting(true);
    setExportErr("");
    try {
      const r = await fetch(`${API_BASE}${EP.transactionsExport}?${params()}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!r.ok)
        throw new Error(
          (await r.json().catch(() => ({}))).message ?? `HTTP ${r.status}`,
        );
      const url = URL.createObjectURL(await r.blob());
      Object.assign(document.createElement("a"), {
        href: url,
        download: "transaksi-kopi-sewu.csv",
      }).click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setExportErr(`Gagal ekspor: ${e.message}`);
    } finally {
      setExporting(false);
    }
  };

  const d = res.data;
  // Naik setiap admin memutuskan pengajuan, agar perbandingan & riwayat koreksi dimuat ulang.
  const [rev, setRev] = useState(0);
  const onDecided = () => {
    res.reload();
    setRev((v) => v + 1);
  };
  // Jumlah halaman bisa menyusut (mis. pembatalan disetujui): jangan tertinggal di halaman kosong.
  useEffect(() => {
    if (
      !res.loading &&
      d?.pagination.page === page &&
      page > d.pagination.pages
    )
      setPage(d.pagination.pages);
  }, [res.loading, d, page]);
  const dirty = Object.values(flt).some(Boolean);
  const activeCount =
    Object.entries(flt).filter(([k, v]) => v && k !== "q").length +
    (sort !== "newest" ? 1 : 0);
  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        eyebrow="OPERASIONAL / TRANSAKSI"
        title="Setiap cup, tercatat."
        subtitle="Log transaksi POS langsung dari database, lengkap dengan filter dan ekspor CSV"
        right={
          <Pill tone="warn">Data simulasi Agt–Okt 2026 + transaksi kasir</Pill>
        }
      />
      <HowToRead id="transaksi">
        <p>
          Bagian atas membandingkan <b>bulan ini dengan bulan lalu</b>: panah
          hijau ▲ berarti naik, merah ▼ berarti turun.
        </p>
        <p>
          Bagian bawah adalah <b>daftar setiap penjualan</b>. Pakai kolom
          pencarian dan pilihan di atas daftar untuk menyaring (misalnya per
          gerobak atau per cara bayar). Penyaring ini hanya memengaruhi daftar,
          bukan kotak perbandingan.
        </p>
        <p>
          <b>Omzet</b> = total uang yang masuk dari penjualan. <b>Ekspor CSV</b>{" "}
          = unduh daftar sesuai filter. <b>Spreadsheet utama</b> membuka arsip
          transaksi bersama.
        </p>
        <p>
          Label <b>Diubah</b> berarti kasir pernah mengoreksi transaksi itu. Di
          bagian paling bawah ada riwayat siapa mengubah atau menghapus apa.
        </p>
      </HowToRead>
      <VoidRequests onDecided={onDecided} />
      <MonthCompare key={rev} />

      {/* ── Filter: pencarian selalu tampil; sisanya jadi laci di HP ── */}
      <section
        className="mt-4 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/60 sm:rounded-3xl sm:p-4"
        role="search"
        aria-label="Filter transaksi"
      >
        <div className="flex items-center gap-2">
          <label className="group flex min-w-0 flex-1 items-center rounded-xl border border-line bg-white transition focus-within:border-amber focus-within:ring-4 focus-within:ring-amber/15">
            <Icon
              name="search"
              size={17}
              className="mx-3 shrink-0 text-muted transition-colors group-focus-within:text-amber"
            />
            <input
              className="min-h-11 w-full min-w-0 bg-transparent pr-3 text-sm text-espresso placeholder:text-muted/60 focus:outline-none"
              type="search"
              placeholder="Cari ID, menu, atau shift…"
              aria-label="Cari"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-amber sm:hidden ${showFilters ? "bg-espresso text-cream ring-espresso" : "bg-white text-espresso ring-line hover:bg-sand"}`}
          >
            Filter
            {activeCount > 0 && (
              <span className="grid min-w-5 place-items-center rounded-full bg-gradient-amber px-1 text-[11px] font-bold text-espresso">
                {activeCount}
              </span>
            )}
            <Icon
              name="chevronDown"
              size={15}
              className={`transition-transform duration-300 ${showFilters ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        <div
          className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none sm:grid-rows-[1fr] ${showFilters ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr] sm:visible"}`}
        >
          <div className="-mx-1 min-h-0 overflow-hidden px-1">
            <div className="grid grid-cols-2 gap-2 pb-1 pt-3 sm:grid-cols-4 lg:grid-cols-7">
              <input
                className={fld}
                type="date"
                aria-label="Dari tanggal"
                value={flt.start_date}
                min={info.range?.min}
                max={flt.end_date || info.range?.max}
                onChange={set("start_date")}
              />
              <input
                className={fld}
                type="date"
                aria-label="Sampai tanggal"
                value={flt.end_date}
                min={flt.start_date || info.range?.min}
                max={info.range?.max}
                onChange={set("end_date")}
              />
              <select
                className={fld}
                aria-label="Gerobak"
                value={flt.cart_id}
                onChange={set("cart_id")}
              >
                <option value="">Semua gerobak</option>
                {info.carts.map((c) => (
                  <option key={c.cart_id} value={c.cart_id}>
                    {c.cart_name}
                  </option>
                ))}
              </select>
              <select
                className={fld}
                aria-label="Pembayaran"
                value={flt.payment_method}
                onChange={set("payment_method")}
              >
                <option value="">Semua bayar</option>
                <option>Tunai</option>
                <option>QRIS</option>
                <option>Tidak Diketahui</option>
              </select>
              <select
                className={fld}
                aria-label="Kategori"
                value={flt.category}
                onChange={set("category")}
              >
                <option value="">Semua kategori</option>
                <option>Kopi</option>
                <option>Non Kopi</option>
                <option>Botolan</option>
              </select>
              <select
                className={fld}
                aria-label="Tipe pesanan"
                value={flt.order_type}
                onChange={set("order_type")}
              >
                <option value="">Semua tipe</option>
                <option value="reguler">Reguler</option>
                <option value="bulk_order">Bulk order</option>
              </select>
              <select
                className={fld}
                aria-label="Urutan"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
                <option value="total_desc">Nilai terbesar</option>
              </select>
            </div>
            {dirty && (
              <button
                type="button"
                className="mb-1 mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-amber-deep transition-colors hover:bg-amber-soft focus-visible:outline-2 focus-visible:outline-amber"
                onClick={() => {
                  setFlt(EMPTY);
                  setQ("");
                  setPage(1);
                }}
              >
                Reset filter
              </button>
            )}
          </div>
        </div>
      </section>

      {res.error && <LoadState error={res.error} />}
      {!d && !res.error && <LoadState />}
      {d && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              className="order-3 lg:order-none"
              icon="receipt"
              label="Transaksi (sesuai filter)"
              value={num(d.summary.total)}
              hint={`${num(d.summary.qty)} item`}
              hintClass="text-muted"
            />
            <Kpi
              className="order-1 col-span-2 lg:order-none lg:col-span-1"
              accent
              icon="wallet"
              label={
                <Term hint="Total uang yang masuk dari penjualan, sebelum dikurangi modal bahan.">
                  Pemasukan (omzet)
                </Term>
              }
              value={rupiah(d.summary.revenue_idr)}
              hint="Jumlah uang dari transaksi yang tampil"
            />
            <Kpi
              className="order-2 col-span-2 lg:order-none lg:col-span-1"
              icon="trendingUp"
              label={
                <Term hint="Pemasukan dikurangi modal bahan (HPP). Belum termasuk sewa, gaji, dan biaya lain.">
                  Untung kotor (perkiraan)
                </Term>
              }
              value={rupiah(d.summary.profit_idr)}
              hint={
                d.summary.revenue_idr
                  ? `Untung ${((d.summary.profit_idr / d.summary.revenue_idr) * 100).toFixed(1).replace(".", ",")}%`
                  : ""
              }
              hintClass="text-muted"
            />
            <Kpi
              className="order-4 lg:order-none"
              icon="coffee"
              label="Rata-rata belanja per transaksi"
              value={rupiah(
                d.summary.total ? d.summary.revenue_idr / d.summary.total : 0,
              )}
              hintClass="text-muted"
            />
          </div>

          <section className="mt-4 overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/60">
            {/* ── Kepala: sama dengan kartu Kelola gerobak & Akun staf ── */}
            <header className="bg-gradient-espresso relative isolate overflow-hidden px-4 pb-5 pt-4 text-cream sm:px-7 sm:pt-6">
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
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
                <div className="min-w-0">
                  <h2 className="text-2xl leading-tight text-cream sm:text-[1.75rem]">
                    Daftar transaksi
                  </h2>
                  <p className="mt-1.5 text-[13px] text-espresso-muted">
                    Halaman {d.pagination.page} dari {num(d.pagination.pages)} ·{" "}
                    {num(d.pagination.total)} data
                  </p>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                  <button
                    type="button"
                    onClick={exportCsv}
                    disabled={exporting || !d.summary.total}
                    className="bg-gradient-amber inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-espresso shadow-cta transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-none disabled:bg-white/10 disabled:text-cream/60 disabled:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                  >
                    <Icon name="download" size={16} />
                    {exporting ? "Menyiapkan…" : "Ekspor CSV"}
                  </button>
                  {spreadsheet.data?.url ? (
                    <a
                      href={spreadsheet.data.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-cream ring-1 ring-white/20 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                    >
                      <Icon name="external" size={16} />
                      Spreadsheet
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-cream/60 ring-1 ring-white/10"
                    >
                      <Icon name="external" size={16} />
                      Belum disetel
                    </button>
                  )}
                </div>
              </div>
            </header>

            <div className="px-3 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-4">
              {exportErr && (
                <p
                  role="alert"
                  className="mb-3 flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
                >
                  <Icon name="alert" size={15} className="mt-px" />
                  {exportErr}
                </p>
              )}
              {!d.rows.length ? (
                <div className="rounded-2xl border border-dashed border-line bg-cream/60 px-4 py-10 text-center">
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-soft text-amber-deep">
                    <Icon name="receipt" size={22} />
                  </span>
                  <p className="mt-3 font-display text-lg text-espresso">
                    Tidak ada transaksi
                  </p>
                  <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted">
                    Tidak ada yang cocok dengan filter saat ini. Coba ubah atau
                    reset filter.
                  </p>
                </div>
              ) : (
                <TxList
                  rows={d.rows}
                  byDay={sort !== "total_desc"}
                  loading={res.loading}
                />
              )}
              <Pager p={d.pagination} onPage={setPage} />
            </div>
          </section>
          <AuditLog key={rev} />
        </>
      )}
    </div>
  );
}

export function Pager({ p, onPage }) {
  if (p.pages <= 1) return null;
  const b =
    "inline-flex min-h-10 items-center justify-center rounded-xl bg-white px-3 text-xs font-semibold text-espresso ring-1 ring-line transition-colors hover:bg-sand disabled:opacity-40 disabled:hover:bg-white focus-visible:outline-2 focus-visible:outline-amber";
  return (
    <nav
      className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      aria-label="Halaman"
    >
      <span className="text-[11.5px] text-muted">{num(p.total)} data</span>
      <div className="flex min-w-0 items-center justify-between gap-1.5 sm:justify-end sm:gap-2">
        <button
          className={b}
          aria-label="Halaman pertama"
          disabled={p.page <= 1}
          onClick={() => onPage(1)}
        >
          «
        </button>
        <button
          className={`${b} flex-1 sm:flex-none`}
          aria-label="Halaman sebelumnya"
          disabled={p.page <= 1}
          onClick={() => onPage(p.page - 1)}
        >
          <span className="sm:hidden">‹</span>
          <span className="hidden sm:inline">Sebelumnya</span>
        </button>
        <span className="shrink-0 rounded-xl bg-cream px-3 py-2 text-xs font-semibold tabular-nums text-espresso">
          {p.page} / {num(p.pages)}
        </span>
        <button
          className={`${b} flex-1 sm:flex-none`}
          aria-label="Halaman berikutnya"
          disabled={p.page >= p.pages}
          onClick={() => onPage(p.page + 1)}
        >
          <span className="sm:hidden">›</span>
          <span className="hidden sm:inline">Berikutnya</span>
        </button>
      </div>
    </nav>
  );
}
