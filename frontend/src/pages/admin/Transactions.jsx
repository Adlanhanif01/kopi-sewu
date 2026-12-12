import { useEffect, useState } from "react";
import Card from "../../components/Card.jsx";
import Kpi from "../../components/Kpi.jsx";
import Icon from "../../components/Icon.jsx";
import { EmptyState } from "../../components/admin/bits.jsx";
import MonthCompare from "../../components/admin/MonthCompare.jsx";
import AuditLog from "../../components/admin/AuditLog.jsx";
import VoidRequests from "../../components/admin/VoidRequests.jsx";
import { HowToRead, Term } from "../../components/admin/Hint.jsx";
import { LoadState, PageHeader, Pill, btnGhost } from "../../components/ui.jsx";
import { api, getToken } from "../../lib/api.js";
import { useApi } from "../../lib/useApi.js";
import { useFilters } from "../../lib/filters.jsx";
import { EP } from "../../lib/endpoints.js";
import { cartLabel, num, rupiah, tgl } from "../../lib/format.js";

const fld =
  "min-h-9 rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-espresso focus-visible:outline-2 focus-visible:outline-amber";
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

export default function Transactions() {
  const info = useFilters();
  const [flt, setFlt] = useState(EMPTY);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("newest");
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState("");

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
      const r = await fetch(`/api/v1${EP.transactionsExport}?${params()}`, {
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
  const dirty = Object.values(flt).some(Boolean);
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
      <VoidRequests />
      <MonthCompare />

      <div
        className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-white p-3 shadow-card sm:grid-cols-4 lg:grid-cols-7"
        role="search"
        aria-label="Filter transaksi"
      >
        <input
          className={`${fld} col-span-2`}
          type="search"
          placeholder="Cari ID, menu, atau shift…"
          aria-label="Cari"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <input
          className={fld}
          type="date"
          aria-label="Dari tanggal"
          value={flt.start_date}
          min={info.range?.min}
          max={info.range?.max}
          onChange={set("start_date")}
        />
        <input
          className={fld}
          type="date"
          aria-label="Sampai tanggal"
          value={flt.end_date}
          min={info.range?.min}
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
        {dirty && (
          <button
            className={fld}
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

      {res.error && <LoadState error={res.error} />}
      {!d && !res.error && <LoadState />}
      {d && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              icon="receipt"
              label="Transaksi (sesuai filter)"
              value={num(d.summary.total)}
              hint={`${num(d.summary.qty)} item`}
              hintClass="text-muted"
            />
            <Kpi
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
              icon="coffee"
              label="Rata-rata belanja per transaksi"
              value={rupiah(
                d.summary.total ? d.summary.revenue_idr / d.summary.total : 0,
              )}
              hintClass="text-muted"
            />
          </div>

          <Card
            className="mt-4"
            title="Daftar transaksi"
            subtitle={`Halaman ${d.pagination.page} dari ${num(d.pagination.pages)}`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={btnGhost}
                  onClick={exportCsv}
                  disabled={exporting || !d.summary.total}
                >
                  <Icon name="download" size={14} />{" "}
                  {exporting ? "Menyiapkan…" : "Ekspor CSV"}
                </button>
                {spreadsheet.data?.url ? (
                  <a
                    href={spreadsheet.data.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={btnGhost}
                  >
                    <Icon name="external" size={14} /> Spreadsheet utama
                  </a>
                ) : (
                  <button type="button" disabled className={btnGhost}>
                    <Icon name="external" size={14} /> Spreadsheet belum disetel
                  </button>
                )}
              </div>
            }
          >
            {exportErr && (
              <p
                role="alert"
                className="mb-2 rounded-xl bg-red-soft p-2.5 text-xs text-red"
              >
                {exportErr}
              </p>
            )}
            {!d.rows.length ? (
              <EmptyState>
                Tidak ada transaksi yang cocok dengan filter.
              </EmptyState>
            ) : (
              <div
                className={`overflow-x-auto ${res.loading ? "opacity-60" : ""}`}
              >
                <table className="w-full min-w-[820px] text-sm">
                  <thead>
                    <tr className="bg-cream text-left text-[11px] tracking-wider text-muted">
                      {[
                        "WAKTU",
                        "ID",
                        "GEROBAK / STAF",
                        "MENU",
                        "QTY",
                        "PEMBAYARAN",
                        "TOTAL",
                      ].map((h) => (
                        <th
                          key={h}
                          className={`px-3 py-2 font-semibold ${["QTY", "TOTAL"].includes(h) ? "text-right" : ""}`}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((r) => (
                      <tr
                        key={r.transaction_id}
                        className="border-t border-line hover:bg-cream"
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted">
                          {tgl(r.timestamp.slice(0, 10), false)}{" "}
                          {r.timestamp.slice(11, 16)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted">
                          {r.transaction_id}
                        </td>
                        <td className="px-3 py-2.5">
                          <b>{cartLabel(r.cart_id)}</b>{" "}
                          <span className="text-muted">· {r.staff}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          {r.menu_name}{" "}
                          {r.edited && (
                            <Pill tone="warn" className="ml-1">
                              Diubah
                            </Pill>
                          )}
                          {r.order_type === "bulk_order" && (
                            <Pill tone="warn" className="ml-1">
                              Bulk
                            </Pill>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {num(r.qty)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Pill tone={PAY_TONE[r.payment_method]}>
                            {r.payment_method}
                          </Pill>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                          {rupiah(r.total_price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager p={d.pagination} onPage={setPage} />
          </Card>
          <AuditLog />
        </>
      )}
    </div>
  );
}

export function Pager({ p, onPage }) {
  if (p.pages <= 1) return null;
  const b =
    "min-h-9 rounded-xl border border-line px-2 text-xs font-semibold text-espresso hover:bg-sand disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-amber sm:px-3";
  return (
    <nav
      className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      aria-label="Halaman"
    >
      <span className="text-[11px] text-muted">{num(p.total)} data</span>
      <div className="flex min-w-0 items-center justify-between gap-1 sm:justify-end sm:gap-2">
        <button
          className={b}
          aria-label="Halaman pertama"
          disabled={p.page <= 1}
          onClick={() => onPage(1)}
        >
          «
        </button>
        <button
          className={b}
          aria-label="Halaman sebelumnya"
          disabled={p.page <= 1}
          onClick={() => onPage(p.page - 1)}
        >
          <span className="sm:hidden">‹</span>
          <span className="hidden sm:inline">Sebelumnya</span>
        </button>
        <span className="shrink-0 px-1 text-xs font-semibold tabular-nums text-espresso">
          {p.page} / {num(p.pages)}
        </span>
        <button
          className={b}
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
