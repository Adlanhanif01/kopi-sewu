import { useMemo, useState } from "react";
import Reveal from "./Reveal.jsx";
import Icon from "./Icon.jsx";
import { Pill } from "./ui.jsx";
import { Collapse, Field, inputBase } from "./admin/formKit.jsx";
import { badgeStyle } from "./admin/avatars.js";
import { api } from "../lib/api.js";
import { useApi } from "../lib/useApi.js";
import { EP } from "../lib/endpoints.js";
import { cartLabel, num } from "../lib/format.js";

const MODES = [
  ["tetap", "Outlet tetap", "Menetap di outlet"],
  ["mangkal", "Mangkal", "Berjualan di satu titik"],
  ["keliling", "Keliling", "Berpindah-pindah titik"],
];
const MODE_NAME = Object.fromEntries(MODES.map(([k, v]) => [k, v]));
const STATUS = {
  aktif: ["Aktif", "ok"],
  offline: ["Offline", "muted"],
  diblokir: ["Izin dicabut", "bad"],
};
const EMPTY = {
  cart_name: "",
  default_mode: "mangkal",
  home_location_id: "",
  cup_capacity: "80",
  staff_alias: "",
};

function SelectBox({ value, onChange, children, required }) {
  return (
    <>
      <select
        className={`${inputBase} appearance-none pr-9`}
        value={value}
        onChange={onChange}
        required={required}
      >
        {children}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        className="pointer-events-none absolute right-3 text-muted"
      />
    </>
  );
}

function CartFields({ v, set, locations, idPreview }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Nama gerobak"
        icon="truck"
        hint={idPreview ? `Kode unit dibuat otomatis: ${idPreview}` : undefined}
      >
        <input
          className={inputBase}
          value={v.cart_name}
          onChange={set("cart_name")}
          maxLength={50}
          required
          autoComplete="off"
          placeholder="mis. Gerobak Sewu 05"
        />
      </Field>
      <Field label="Mode operasi" icon="navigation">
        <SelectBox value={v.default_mode} onChange={set("default_mode")}>
          {MODES.map(([k, name, desc]) => (
            <option key={k} value={k}>
              {name} – {desc}
            </option>
          ))}
        </SelectBox>
      </Field>
      <Field
        label="Lokasi basis"
        icon="pin"
        hint="Titik awal gerobak sebelum staf membagikan GPS."
      >
        <SelectBox
          value={v.home_location_id}
          onChange={set("home_location_id")}
          required
        >
          <option value="">Pilih lokasi…</option>
          {locations.map((l) => (
            <option key={l.location_id} value={l.location_id}>
              {l.location_name}
            </option>
          ))}
        </SelectBox>
      </Field>
      <Field
        label="Kapasitas cup"
        icon="coffee"
        hint="Stok cup maksimal per shift."
      >
        <input
          className={inputBase}
          type="number"
          inputMode="numeric"
          min={1}
          max={1000}
          step={1}
          value={v.cup_capacity}
          onChange={set("cup_capacity")}
          required
        />
      </Field>
      <Field
        label="Nama panggilan penjaga (opsional)"
        icon="user"
        hint="Dipakai sebagai label sebelum akun staf dibuat."
        className="sm:col-span-2"
      >
        <input
          className={inputBase}
          value={v.staff_alias}
          onChange={set("staff_alias")}
          maxLength={30}
          autoComplete="off"
          placeholder="mis. Rider E"
        />
      </Field>
    </div>
  );
}

// Kelola gerobak (data langsung dari DB): tambah, ubah, hapus.
// Kontrak: POST /admin/carts, PATCH/DELETE /admin/carts/:cart_id.
export default function CartManager({ carts, onChanged }) {
  const locs = useApi(EP.locationList);
  const locations = locs.data?.locations ?? [];
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [edit, setEdit] = useState(EMPTY);
  const [editErr, setEditErr] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const [delErr, setDelErr] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");

  const stats = useMemo(
    () => ({
      total: carts.length,
      mobile: carts.filter((c) => c.default_mode !== "tetap").length,
      outlet: carts.filter((c) => c.default_mode === "tetap").length,
    }),
    [carts],
  );
  const nextId = useMemo(() => {
    const max = carts.reduce(
      (m, c) => Math.max(m, parseInt(c.cart_id.slice(4), 10) || 0),
      -1,
    );
    return `CRT-${String(max + 1).padStart(2, "0")}`;
  }, [carts]);

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setE = (k) => (e) => setEdit((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setFormErr("");
    setNotice("");
    setSaving(true);
    try {
      const { cart } = await api(EP.carts, {
        method: "POST",
        body: JSON.stringify({
          ...form,
          cart_name: form.cart_name.trim(),
          staff_alias: form.staff_alias.trim(),
          cup_capacity: Number(form.cup_capacity),
        }),
      });
      setNotice(
        `${cart.cart_name} (${cart.cart_id}) ditambahkan ke armada. Daftarkan stafnya di bagian Akun staf di bawah.`,
      );
      setForm(EMPTY);
      setOpen(false);
      onChanged?.();
    } catch (err) {
      setFormErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (c) => {
    setConfirmId(null);
    setDelErr("");
    setEditId(c.cart_id);
    setEdit({
      cart_name: c.cart_name,
      default_mode: c.default_mode,
      home_location_id: c.home_location_id ?? "",
      cup_capacity: String(c.cup_capacity),
      staff_alias: c.staff_alias ?? "",
    });
    setEditErr("");
  };
  const saveEdit = async (c) => {
    setEditErr("");
    const body = {};
    const name = edit.cart_name.trim();
    const alias = edit.staff_alias.trim();
    if (name !== c.cart_name) body.cart_name = name;
    if (edit.default_mode !== c.default_mode)
      body.default_mode = edit.default_mode;
    if (edit.home_location_id && edit.home_location_id !== c.home_location_id)
      body.home_location_id = edit.home_location_id;
    if (Number(edit.cup_capacity) !== c.cup_capacity)
      body.cup_capacity = Number(edit.cup_capacity);
    if (alias !== (c.staff_alias ?? "")) body.staff_alias = alias;
    if (!Object.keys(body).length) return setEditId(null);
    setBusyId(c.cart_id);
    try {
      await api(EP.cart(c.cart_id), {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setNotice(`Perubahan ${name || c.cart_name} tersimpan.`);
      setEditId(null);
      onChanged?.();
    } catch (err) {
      setEditErr(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (c) => {
    setBusyId(c.cart_id);
    setDelErr("");
    setNotice("");
    try {
      const r = await api(EP.cart(c.cart_id), { method: "DELETE" });
      setNotice(r.message ?? "Gerobak dihapus.");
      setConfirmId(null);
      onChanged?.();
    } catch (err) {
      setDelErr(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Reveal className="mt-4 min-w-0">
      <section className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/60">
        {/* ── Kepala: sama dengan kartu Akun staf ── */}
        <header className="bg-gradient-espresso relative isolate overflow-hidden px-5 pb-6 pt-5 text-cream sm:px-7 sm:pt-6">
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
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-4">
            <div className="min-w-0 max-w-md">
              <h2 className="text-2xl leading-tight text-cream sm:text-[1.75rem]">
                Kelola gerobak
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-espresso-muted">
                Tambah unit baru, atur kapasitas dan lokasi basis, atau hapus
                gerobak yang tidak dipakai lagi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber sm:w-auto ${open ? "bg-white/10 text-cream ring-1 ring-white/20 hover:bg-white/15" : "bg-gradient-amber text-espresso shadow-cta hover:brightness-105 active:scale-[0.98]"}`}
            >
              <Icon
                name="plus"
                size={17}
                className={`transition-transform duration-300 ${open ? "rotate-45" : ""}`}
              />
              {open ? "Tutup form" : "Tambah gerobak"}
            </button>
          </div>

          <dl className="mt-5 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-2.5">
            {[
              ["grid", "Total unit", "Total", stats.total],
              ["truck", "Gerobak keliling & mangkal", "Gerobak", stats.mobile],
              ["store", "Outlet tetap", "Outlet", stats.outlet],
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

        <div className="px-4 pb-4 pt-4 sm:px-7 sm:pb-6">
          {notice && (
            <p
              role="status"
              className="anim-rise mb-4 flex items-start gap-2.5 rounded-2xl bg-emerald-soft px-3.5 py-3 text-[13px] text-espresso"
            >
              <Icon
                name="checkCircle"
                size={18}
                className="mt-px text-emerald"
              />
              <span>{notice}</span>
            </p>
          )}

          {/* ── Form tambah gerobak ── */}
          <Collapse open={open}>
            <form
              onSubmit={submit}
              className="mb-5 rounded-2xl border border-amber/25 bg-linear-to-br from-amber-soft/70 via-cream to-cream p-4 sm:p-5"
            >
              <p className="mb-4 flex items-center gap-2 font-display text-lg text-espresso">
                <span className="grid size-8 place-items-center rounded-xl bg-gradient-amber text-espresso shadow-cta">
                  <Icon name="truck" size={16} />
                </span>
                Gerobak baru
              </p>
              <CartFields
                v={form}
                set={setF}
                locations={locations}
                idPreview={nextId}
              />
              {locs.error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
                >
                  Gagal memuat daftar lokasi: {locs.error}
                </p>
              )}
              {formErr && (
                <p
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
                >
                  <Icon name="alert" size={15} className="mt-px" />
                  {formErr}
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-gradient-amber inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-espresso shadow-cta transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  <Icon name="check" size={17} />
                  {saving ? "Menyimpan…" : "Simpan gerobak"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setFormErr("");
                  }}
                  className="min-h-11 rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
                >
                  Batal
                </button>
              </div>
            </form>
          </Collapse>

          {/* ── Daftar gerobak ── */}
          {!carts.length && (
            <div className="rounded-2xl border border-dashed border-line bg-cream/60 px-4 py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-soft text-amber-deep">
                <Icon name="truck" size={22} />
              </span>
              <p className="mt-3 font-display text-lg text-espresso">
                Belum ada gerobak
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted">
                Tambahkan unit pertama agar bisa ditugaskan ke staf dan tampil
                di peta.
              </p>
            </div>
          )}

          <ul className="space-y-2.5">
            {carts.map((c) => {
              const isEdit = editId === c.cart_id;
              const isDel = confirmId === c.cart_id;
              const busy = busyId === c.cart_id;
              const [stLabel, stTone] = STATUS[c.status] ?? STATUS.offline;
              const staffText = c.staff?.length
                ? c.staff.map((s) => s.full_name).join(", ")
                : c.staff_alias
                  ? `Alias: ${c.staff_alias} (belum ada akun)`
                  : "Belum ada penjaga";
              return (
                <li
                  key={c.cart_id}
                  className={`rounded-2xl border bg-white transition-all duration-300 ${isEdit ? "border-amber/50 shadow-card ring-4 ring-amber/10" : isDel ? "border-red/40 bg-red-soft/40" : "border-line hover:border-amber/40 hover:shadow-card"}`}
                >
                  <div className="grid gap-3 p-3.5 sm:flex sm:items-start sm:gap-4 sm:p-4">
                    <div className="flex min-w-0 items-start gap-3 sm:flex-1">
                      <span
                        aria-hidden="true"
                        style={badgeStyle(c.default_mode)}
                        className="grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)]"
                      >
                        {c.default_mode === "tetap" ? (
                          <Icon name="store" size={22} />
                        ) : (
                          <span className="font-display text-base">
                            {cartLabel(c.cart_id)}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 sm:justify-start">
                          <p className="truncate font-display text-[1.05rem] leading-tight text-espresso">
                            {c.cart_name}
                          </p>
                          <Pill
                            tone={stTone}
                            className="shrink-0 py-0.5! text-[11.5px]!"
                          >
                            {stLabel}
                          </Pill>
                        </div>
                        <p className="mt-1 truncate text-[12px] text-muted">
                          <span className="tabular-nums">{c.cart_id}</span> ·{" "}
                          {staffText}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-2.5 py-1 text-xs font-semibold text-amber-deep">
                            <Icon name="navigation" size={13} />
                            {MODE_NAME[c.default_mode] ?? c.default_mode}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-sand px-2.5 py-1 text-xs font-semibold text-espresso">
                            <Icon
                              name="coffee"
                              size={13}
                              className="text-muted"
                            />
                            {num(c.cup_capacity)} cup
                          </span>
                          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-sand px-2.5 py-1 text-xs font-semibold text-espresso">
                            <Icon name="pin" size={13} className="text-muted" />
                            <span className="truncate">
                              {c.home_location_name ?? "Belum ada lokasi"}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {isDel ? (
                      <div className="anim-rise flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                        <span className="text-[13px] font-semibold text-red">
                          Hapus {c.cart_name}?
                        </span>
                        <span className="flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => remove(c)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-red px-3.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red"
                          >
                            <Icon name="trash" size={14} />
                            {busy ? "Menghapus…" : "Ya, hapus"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmId(null);
                              setDelErr("");
                            }}
                            className="min-h-10 rounded-xl bg-white px-3.5 text-xs font-semibold text-espresso ring-1 ring-line hover:bg-sand focus-visible:outline-2 focus-visible:outline-amber"
                          >
                            Batal
                          </button>
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 sm:flex">
                        <button
                          type="button"
                          onClick={() =>
                            isEdit ? setEditId(null) : startEdit(c)
                          }
                          aria-expanded={isEdit}
                          className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-amber ${isEdit ? "bg-espresso text-cream ring-espresso" : "bg-white text-espresso ring-line hover:bg-sand"}`}
                        >
                          <Icon name="edit" size={14} />
                          {isEdit ? "Tutup" : "Ubah"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditId(null);
                            setDelErr("");
                            setConfirmId(c.cart_id);
                          }}
                          aria-label={`Hapus ${c.cart_name}`}
                          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-semibold text-espresso ring-1 ring-line transition-colors hover:bg-red-soft hover:text-red hover:ring-red/30 focus-visible:outline-2 focus-visible:outline-amber"
                        >
                          <Icon name="trash" size={14} />
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>

                  {isDel && delErr && (
                    <p
                      role="alert"
                      className="anim-rise mx-3.5 mb-3.5 flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red sm:mx-4 sm:mb-4"
                    >
                      <Icon name="alert" size={15} className="mt-px" />
                      {delErr}
                    </p>
                  )}

                  <Collapse open={isEdit}>
                    <div className="mx-3.5 mb-3.5 rounded-xl bg-cream p-3.5 sm:mx-4 sm:mb-4 sm:p-4">
                      <CartFields v={edit} set={setE} locations={locations} />
                      {editErr && (
                        <p
                          role="alert"
                          className="mt-4 flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
                        >
                          <Icon name="alert" size={15} className="mt-px" />
                          {editErr}
                        </p>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => saveEdit(c)}
                          className="bg-gradient-amber inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-espresso shadow-cta transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                        >
                          <Icon name="check" size={16} />
                          {busy ? "Menyimpan…" : "Simpan perubahan"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditId(null)}
                          className="min-h-11 rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-white hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  </Collapse>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </Reveal>
  );
}
