import { useState } from "react";
import Kpi from "../../components/Kpi.jsx";
import FilterBar from "../../components/FilterBar.jsx";
import Switch from "../../components/Switch.jsx";
import AddMenuForm from "../../components/admin/AddMenuForm.jsx";
import { HowToRead, Term } from "../../components/admin/Hint.jsx";
import Icon from "../../components/Icon.jsx";
import {
  LoadState,
  PageHeader,
  Pill,
  SegTabs,
} from "../../components/ui.jsx";
import { api } from "../../lib/api.js";
import { useApi } from "../../lib/useApi.js";
import { useFilters } from "../../lib/filters.jsx";
import { EP } from "../../lib/endpoints.js";
import { num, persen, rupiah } from "../../lib/format.js";

const CATS = [
  ["semua", "Semua"],
  ["Kopi", "Kopi"],
  ["Non Kopi", "Non Kopi"],
  ["Botolan", "Botolan"],
];
// Aksi ketersediaan langsung tersimpan; detail harga diubah lewat form edit.
function useRowEdit(m, onSaved) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const patch = async (body) => {
    setBusy(true);
    setErr("");
    try {
      await api(EP.adminMenuItem(m.menu_id), {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, patch };
}

function Thumb({ m }) {
  const [broken, setBroken] = useState(false);
  const box = `size-16 shrink-0 rounded-2xl bg-sand ring-1 ring-line/60 ${m.is_available ? "" : "opacity-60 grayscale"}`;
  return m.image_url && !broken ? (
    <img
      src={m.image_url}
      alt=""
      loading="lazy"
      className={`${box} object-cover`}
      onError={() => setBroken(true)}
    />
  ) : (
    <span className={`${box} grid place-items-center text-muted`}>
      <Icon name="coffee" size={22} />
    </span>
  );
}

const Baru = () => (
  <span className="ml-2 rounded-full bg-emerald px-2 py-0.5 align-middle text-[10px] font-bold text-white">
    BARU
  </span>
);

function Stat({ label, value, sub, tone = "text-espresso" }) {
  return (
    <div className="min-w-0 px-2 py-2 sm:px-2.5">
      <p className="text-[10.5px] font-semibold text-muted">{label}</p>
      <p
        className={`mt-0.5 break-words text-[12px] font-bold tabular-nums sm:text-[13px] ${tone}`}
      >
        {value}
      </p>
      <p className="truncate text-[11px] tabular-nums text-muted">{sub}</p>
    </div>
  );
}

function MenuCard({ m, onSaved, fresh, onEdit }) {
  const r = useRowEdit(m, onSaved);
  const profit = m.price - m.hpp_asumsi;
  return (
    <li
      className={`flex min-w-0 flex-col rounded-2xl border p-3.5 transition-all duration-300 sm:p-4 ${
        fresh
          ? "border-emerald/40 bg-emerald-soft/40"
          : m.is_available
            ? "border-line bg-white hover:border-amber/40 hover:shadow-card"
            : "border-line bg-cream/70"
      }`}
    >
      <div className="flex items-start gap-3">
        <Thumb m={m} />
        <div className="min-w-0 flex-1">
          <p className="break-words font-display text-[1.05rem] leading-tight text-espresso">
            {m.menu_name}
            {fresh && <Baru />}
          </p>
          <p className="mt-1 text-[11.5px] tabular-nums text-muted">
            {m.menu_id}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Pill tone="warn" className="py-0.5!">
              {m.category}
            </Pill>
            <Pill className="py-0.5!">per {m.unit_type}</Pill>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1">
          <Switch
            on={m.is_available}
            onChange={(v) => !r.busy && r.patch({ is_available: v })}
            label={`Ketersediaan ${m.menu_name}`}
          />
          <span
            className={`text-[11px] font-semibold ${m.is_available ? "text-emerald" : "text-muted"}`}
          >
            {m.is_available ? "Tersedia" : "Habis"}
          </span>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-cream px-3 py-2.5">
          <p className="text-[11px] font-semibold text-muted">Harga jual</p>
          <p className="mt-0.5 font-display text-base tabular-nums text-espresso">
            {rupiah(m.price)}
          </p>
        </div>
        <div className="rounded-xl bg-cream px-3 py-2.5">
          <p className="text-[11px] font-semibold text-muted">Modal / HPP</p>
          <p className="mt-0.5 font-display text-base tabular-nums text-espresso">
            {rupiah(m.hpp_asumsi)}
          </p>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-3 divide-x divide-line rounded-xl bg-cream ring-1 ring-line/60">
        <Stat
          label={`Untung/${m.unit_type}`}
          value={rupiah(profit)}
          sub={`${persen(m.margin_pct)}%`}
          tone={profit < 0 ? "text-red" : "text-emerald"}
        />
        <Stat label="Terjual" value={num(m.qty_sold)} sub={m.unit_type} />
        <Stat
          label="Omzet"
          value={rupiah(m.revenue_idr)}
          sub={`${persen(m.revenue_share_pct)}% total`}
        />
      </div>

      <div className="mt-auto">
        {r.err && (
          <p
            role="alert"
            className="mt-2.5 flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
          >
            <Icon name="alert" size={15} className="mt-px shrink-0" />
            {r.err}
          </p>
        )}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => onEdit(m)}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-espresso ring-1 ring-line transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-amber"
          >
            <Icon name="edit" size={16} />
            Edit menu
          </button>
        </div>
      </div>
    </li>
  );
}

export default function MenuAdmin() {
  const f = useFilters();
  const res = useApi(f.ready ? `${EP.adminMenu}?${f.qs()}` : null);
  const [cat, setCat] = useState("semua");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [added, setAdded] = useState(null);
  const [notice, setNotice] = useState("");
  if (res.error && !res.data) return <LoadState error={res.error} />;
  if (!res.data) return <LoadState />;
  const all = res.data.menu;
  const rows = all.filter((m) => cat === "semua" || m.category === cat);
  const avail = all.filter((m) => m.is_available).length;
  const best = all
    .filter((m) => m.profit_idr > 0)
    .sort((a, b) => b.profit_idr - a.profit_idr)[0];
  const avgMargin =
    all.reduce((a, m) => a + m.margin_pct, 0) / (all.length || 1);

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        eyebrow="OPERASIONAL / MENU"
        title="Atur menu, jaga untung."
        subtitle="Ubah harga, tandai menu habis, atau tambah menu baru. Semua perubahan langsung terlihat di kasir staf dan halaman pelanggan."
        right={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Pill tone="warn" className="max-sm:order-2">
              Modal (HPP) = perkiraan tim data
            </Pill>
            {!adding && (
              <button
                type="button"
                onClick={() => {
                  setAdded(null);
                  setEditing(null);
                  setAdding(true);
                }}
                className="bg-gradient-amber inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-espresso shadow-cta transition hover:brightness-105 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber max-sm:order-1 sm:w-auto"
              >
                <Icon name="plus" size={17} /> Tambah menu
              </button>
            )}
          </div>
        }
      />
      <HowToRead id="menu">
        <p>
          <b>Harga jual</b> = harga yang dibayar pelanggan. <b>Modal (HPP)</b> =
          perkiraan biaya bahan dan gelas untuk satu porsi. <b>Untung</b> =
          harga jual dikurangi modal.
        </p>
        <p>
          Pilih <b>Edit menu</b> untuk mengubah detail dan harga. Saklar{" "}
          <b>Tersedia/Habis</b> langsung berlaku tanpa perlu Simpan. Transaksi
          lama tidak ikut berubah.
        </p>
        <p>
          Punya menu baru? Tekan tombol <b>Tambah menu</b> di kanan atas.
        </p>
      </HowToRead>
      {(adding || editing) && (
        <AddMenuForm
          key={editing?.menu_id ?? "new-menu"}
          menu={editing ?? undefined}
          onCancel={() => {
            setAdding(false);
            setEditing(null);
          }}
          onAdded={(m) => {
            setAdding(false);
            setEditing(null);
            setAdded(m);
            setNotice("");
            setCat("semua");
            res.reload();
          }}
          onUpdated={(m) => {
            setAdding(false);
            setEditing(null);
            setNotice(`Menu “${m.menu_name}” berhasil diperbarui.`);
            res.reload();
          }}
          onDeleted={(m) => {
            setAdding(false);
            setEditing(null);
            setNotice(`Menu “${m.menu_name}” berhasil dihapus.`);
            res.reload();
          }}
        />
      )}
      {added && (
        <p
          role="status"
          className="anim-rise mt-4 flex items-start gap-2.5 rounded-2xl bg-emerald-soft px-3.5 py-3 text-[13px] font-semibold text-emerald"
        >
          <Icon name="checkCircle" size={18} className="mt-px shrink-0" />
          Menu “{added.menu_name}” berhasil ditambahkan dan sudah bisa dijual.
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="anim-rise mt-4 rounded-2xl bg-emerald-soft px-3.5 py-3 text-[13px] font-semibold text-emerald"
        >
          {notice}
        </p>
      )}
      <FilterBar noCart />
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <Kpi
          icon="coffee"
          label="Menu tersedia"
          value={`${avail}/${all.length}`}
          hint={
            avail < all.length
              ? `${all.length - avail} ditandai habis`
              : "Semua menu tersedia"
          }
          hintClass="text-muted"
        />
        <Kpi
          icon="trendingUp"
          label={
            <Term hint="Dari setiap Rp 100 harga jual, sekian rupiah menjadi untung setelah dikurangi modal bahan. Dihitung rata-rata semua menu.">
              Untung rata-rata
            </Term>
          }
          value={`${persen(avgMargin.toFixed(1))}%`}
          hint="Harga jual dikurangi modal, rata-rata semua menu"
          hintClass="text-muted"
        />
        <Kpi
          accent
          icon="wallet"
          label="Menu paling menguntungkan"
          value={best?.menu_name ?? "—"}
          hint={
            best
              ? `Untung ${rupiah(best.profit_idr)} pada periode`
              : "Belum ada penjualan pada periode"
          }
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {/* ── Katalog: kepala espresso senada kartu gerobak & staf ── */}
      <section className="mt-4 overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/60">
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
          <h2 className="text-2xl leading-tight text-cream sm:text-[1.75rem]">
            Katalog menu
          </h2>
          <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-espresso-muted">
            Edit detail menu atau ubah ketersediaan. Transaksi lama tidak
            berubah.
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-2.5">
            {[
              ["coffee", "Total menu", "Total", all.length],
              ["checkCircle", "Tersedia dijual", "Tersedia", avail],
              ["x", "Ditandai habis", "Habis", all.length - avail],
            ].map(([icon, long, short, v]) => (
              <div
                key={long}
                className="flex flex-col gap-2 rounded-2xl bg-white/[0.07] p-2.5 ring-1 ring-white/10 backdrop-blur-sm sm:flex-row sm:items-center sm:gap-2.5 sm:py-2 sm:pl-2.5 sm:pr-4"
              >
                <span className="grid size-8 place-items-center rounded-xl bg-amber/20 text-amber">
                  <Icon name={icon} size={16} />
                </span>
                <div>
                  <dd className="font-display text-xl leading-none tabular-nums text-cream sm:text-lg">
                    {v}
                  </dd>
                  <dt className="mt-1 text-[11.5px] leading-tight text-espresso-muted sm:mt-0.5">
                    <span className="sm:hidden">{short}</span>
                    <span className="hidden sm:inline">{long}</span>
                  </dt>
                </div>
              </div>
            ))}
          </dl>
        </header>

        <div className="px-3 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-4">
          <div className="no-scrollbar mb-3 overflow-x-auto">
            <SegTabs
              value={cat}
              onChange={setCat}
              options={CATS}
              label="Kategori"
              className="w-max"
            />
          </div>

          {!rows.length ? (
            <div className="rounded-2xl border border-dashed border-line bg-cream/60 px-4 py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-soft text-amber-deep">
                <Icon name="coffee" size={22} />
              </span>
              <p className="mt-3 font-display text-lg text-espresso">
                Tidak ada menu
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted">
                Belum ada menu pada kategori ini.
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {rows.map((m) => (
                <MenuCard
                  key={`${m.menu_id}-${m.price}-${m.hpp_asumsi}`}
                  m={m}
                  fresh={added?.menu_id === m.menu_id}
                  onSaved={res.reload}
                  onEdit={(menu) => {
                    setAdding(false);
                    setNotice("");
                    setEditing(menu);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
