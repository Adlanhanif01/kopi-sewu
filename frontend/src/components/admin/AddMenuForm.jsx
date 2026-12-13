import { useState } from "react";
import Icon from "../Icon.jsx";
import { Field, inputBase } from "./formKit.jsx";
import { btnPrimary, SegTabs } from "../ui.jsx";
import { api } from "../../lib/api.js";
import { EP } from "../../lib/endpoints.js";
import { persen, rupiah } from "../../lib/format.js";

const CATS = [
  ["Kopi", "Kopi"],
  ["Non Kopi", "Non Kopi"],
  ["Botolan", "Botolan"],
];

const digits = (v) => v.replace(/\D/g, "");

/** Form tambah menu baru. Tersimpan ke tabel `menu` (POST /admin/menu) dan otomatis muncul di portal staf & halaman pelanggan. */
export default function AddMenuForm({ onAdded, onCancel }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Kopi");
  const [price, setPrice] = useState("");
  const [hpp, setHpp] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const unit = category === "Botolan" ? "botol" : "cup";
  const p = Number(price);
  const h = Number(hpp);
  const priceOk = p >= 1000;
  const hppTooHigh = priceOk && hpp !== "" && h > p;
  const valid =
    name.trim().length >= 2 &&
    priceOk &&
    hpp !== "" &&
    !hppTooHigh &&
    (!photo.trim() || /^https:\/\//.test(photo.trim()));
  const profit = p - h;
  const margin = p > 0 ? Math.round((profit / p) * 1000) / 10 : 0;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setErr("");
    try {
      const r = await api(EP.adminMenu, {
        method: "POST",
        body: JSON.stringify({
          menu_name: name.trim(),
          category,
          price: p,
          hpp_asumsi: h,
          image_url: photo.trim(),
        }),
      });
      onAdded(r.menu);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="anim-rise mt-4 rounded-3xl border border-amber/25 bg-linear-to-br from-amber-soft/70 via-cream to-cream p-4 shadow-card sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="bg-gradient-amber grid size-9 shrink-0 place-items-center rounded-xl text-espresso shadow-cta">
            <Icon name="coffee" size={17} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg leading-tight text-espresso">
              Tambah menu baru
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
              Langsung muncul di kasir staf dan halaman pelanggan. Dijual per{" "}
              {unit}.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Tutup form"
          className="grid size-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-white hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
        >
          <Icon name="x" size={18} />
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Nama menu"
          icon="coffee"
          hint="Tulis seperti yang pelanggan lihat di daftar menu."
          className="sm:col-span-2"
        >
          <input
            className={inputBase}
            value={name}
            maxLength={60}
            placeholder="Contoh: Es Kopi Aren"
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <div className="sm:col-span-2">
          <p className="text-[13px] font-semibold text-espresso">Jenis menu</p>
          <div className="no-scrollbar mt-1.5 overflow-x-auto">
            <SegTabs
              value={category}
              onChange={setCategory}
              options={CATS}
              label="Jenis menu"
              className="w-max"
            />
          </div>
        </div>

        <Field
          label="Harga jual (Rp)"
          icon="wallet"
          hint="Harga yang dibayar pelanggan."
        >
          <input
            className={inputBase}
            inputMode="numeric"
            placeholder="18000"
            value={price}
            onChange={(e) => setPrice(digits(e.target.value))}
          />
        </Field>
        <Field
          label={`Modal per ${unit} / HPP (Rp)`}
          icon="receipt"
          hint="Perkiraan biaya bahan dan gelas per porsi. Belum tahu pastinya? Isi perkiraan dulu, bisa diubah nanti."
        >
          <input
            className={inputBase}
            inputMode="numeric"
            placeholder="8000"
            value={hpp}
            onChange={(e) => setHpp(digits(e.target.value))}
          />
        </Field>
        <Field
          label="Link foto (boleh dikosongkan)"
          icon="image"
          hint="Tempel link Google Drive foto menu. Pastikan aksesnya “Siapa saja yang memiliki link”."
          className="sm:col-span-2"
        >
          <input
            className={inputBase}
            type="url"
            inputMode="url"
            placeholder="https://drive.google.com/file/d/…"
            value={photo}
            onChange={(e) => setPhoto(e.target.value)}
          />
        </Field>
      </div>

      <div className="mt-4" aria-live="polite">
        {hppTooHigh ? (
          <p className="flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2.5 text-[13px] font-semibold text-red">
            <Icon name="alert" size={16} className="mt-px shrink-0" />
            Modal lebih besar dari harga jual, menu ini akan rugi. Periksa lagi
            angkanya.
          </p>
        ) : priceOk && hpp !== "" ? (
          <p className="flex items-start gap-2 rounded-xl bg-emerald-soft px-3 py-2.5 text-[13px] font-semibold text-emerald">
            <Icon name="trendingUp" size={16} className="mt-px shrink-0" />
            Untung per {unit}: {rupiah(profit)} ({persen(margin)}% dari harga
            jual)
          </p>
        ) : (
          <p className="rounded-xl bg-sand px-3 py-2.5 text-[13px] text-muted">
            Isi harga dan modal, perkiraan untung per {unit} akan muncul di
            sini.
          </p>
        )}
      </div>

      {err && (
        <p
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
        >
          <Icon name="alert" size={15} className="mt-px" />
          {err}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="submit" disabled={!valid || busy} className={btnPrimary}>
          <Icon name="plus" size={17} />
          {busy ? "Menyimpan…" : "Simpan menu"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
        >
          Batal
        </button>
      </div>
    </form>
  );
}
