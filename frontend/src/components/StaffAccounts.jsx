import { useEffect, useMemo, useState } from "react";
import Reveal from "./Reveal.jsx";
import Icon from "./Icon.jsx";
import { Collapse, Field, inputBase } from "./admin/formKit.jsx";
import { avatarOf, initials } from "./admin/avatars.js";
import { api } from "../lib/api.js";
import { EP } from "../lib/endpoints.js";

const EMPTY = {
  full_name: "",
  username: "",
  password: "",
  assigned_cart_id: "",
};

const slugUsername = (name) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 40);

const makePassword = () => {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint32Array(10);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join("");
};

const strengthOf = (pw) => {
  if (!pw) return { n: 0, label: "", bar: "bg-black/10" };
  let n = 0;
  if (pw.length >= 8) n++;
  if (pw.length >= 11) n++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) n++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]|[A-Za-z]/.test(pw)) n++;
  n = Math.min(n, 4);
  const map = [
    { label: "Terlalu pendek", bar: "bg-red" },
    { label: "Cukup", bar: "bg-amber" },
    { label: "Lumayan kuat", bar: "bg-amber" },
    { label: "Kuat", bar: "bg-emerald" },
    { label: "Sangat kuat", bar: "bg-emerald" },
  ];
  return { n, ...map[n] };
};

function CartSelect({ value, onChange, options, required }) {
  return (
    <select
      className={`${inputBase} appearance-none pr-9`}
      value={value}
      onChange={onChange}
      required={required}
    >
      <option value="">Pilih gerobak…</option>
      {options.map((c) => (
        <option key={c.cart_id} value={c.cart_id}>
          {c.cart_name ?? c.cart_id}
        </option>
      ))}
    </select>
  );
}

function PasswordInput({ value, onChange, placeholder, required, id }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <input
        id={id}
        className={inputBase}
        type={show ? "text" : "password"}
        value={value}
        onChange={onChange}
        minLength={8}
        maxLength={72}
        required={required}
        placeholder={placeholder}
        autoComplete="new-password"
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        className="mr-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
      >
        <Icon name={show ? "eyeOff" : "eye"} size={17} />
      </button>
    </>
  );
}

function StrengthMeter({ pw }) {
  const st = strengthOf(pw);
  return (
    <div className="mt-2 flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${st.n >= i ? st.bar : "bg-black/10"}`}
          />
        ))}
      </div>
      <span className="w-24 text-right text-[11.5px] font-semibold text-muted">
        {st.label}
      </span>
    </div>
  );
}

function CopyChip({ text, children }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      title="Salin username"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        } catch {
          /* clipboard bisa diblokir; abaikan */
        }
      }}
      className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-xs font-semibold text-espresso transition-colors hover:bg-amber-soft focus-visible:outline-2 focus-visible:outline-amber"
    >
      {children}
      <Icon
        name={done ? "check" : "copy"}
        size={12}
        className={done ? "text-emerald" : "text-muted"}
      />
    </button>
  );
}

// Akun staf (data langsung dari DB): daftar, tambah, ubah gerobak/reset sandi, hapus.
// Kontrak: GET/POST /admin/staff, PATCH/DELETE /admin/staff/:user_id.
export default function StaffAccounts({ carts, onChanged }) {
  const [list, setList] = useState(null);
  const [dbCarts, setDbCarts] = useState(null); // gerobak asli dari DB (dikirim bersama daftar staf)
  const [editId, setEditId] = useState(null);
  const [edit, setEdit] = useState({ assigned_cart_id: "", password: "" });
  const [editErr, setEditErr] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [userTouched, setUserTouched] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");
  const [delErr, setDelErr] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    let alive = true;
    api(EP.staffAccounts)
      .then((d) => {
        if (!alive) return;
        setList(d.staff);
        if (Array.isArray(d.carts)) setDbCarts(d.carts);
      })
      .catch((e) => {
        if (!alive) return;
        setLoadErr(e.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Daftar gerobak segar dari halaman (ikut berubah saat gerobak ditambah/diubah/dihapus).
  const cartOptions = carts?.length ? carts : (dbCarts ?? []);
  const cartName = (id, fallback) =>
    cartOptions.find((c) => c.cart_id === id)?.cart_name ??
    fallback ??
    id ??
    "-";

  const stats = useMemo(() => {
    const all = list ?? [];
    const assigned = all.filter((s) => s.assigned_cart_id).length;
    return { total: all.length, assigned, free: all.length - assigned };
  }, [list]);

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k || !list) return list;
    return list.filter((s) =>
      `${s.full_name} ${s.username} ${s.user_id}`.toLowerCase().includes(k),
    );
  }, [list, q]);

  const setField = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const onName = (e) => {
    const v = e.target.value;
    setForm((f) => ({
      ...f,
      full_name: v,
      username: userTouched ? f.username : slugUsername(v),
    }));
  };

  const closeForm = () => {
    setOpen(false);
    setFormErr("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setFormErr("");
    setNotice("");
    setDelErr("");
    setSaving(true);
    const body = {
      ...form,
      full_name: form.full_name.trim(),
      username: form.username.trim(),
    };
    try {
      const { staff } = await api(EP.staffAccounts, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setList((l) => [staff, ...(l ?? [])]);
      setNotice(
        `Akun ${staff.full_name} berhasil dibuat. Berikan username dan kata sandinya kepada yang bersangkutan.`,
      );
      setForm(EMPTY);
      setUserTouched(false);
      setOpen(false);
      onChanged?.();
    } catch (err) {
      setFormErr(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s) => {
    setBusyId(s.user_id);
    setNotice("");
    setDelErr("");
    try {
      const r = await api(EP.staffAccount(s.user_id), { method: "DELETE" });
      setList((l) => l.filter((x) => x.user_id !== s.user_id));
      setNotice(r.message ?? "Akun staf dihapus.");
      onChanged?.();
    } catch (err) {
      setDelErr(`Gagal menghapus: ${err.message}`);
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  };

  const startEdit = (s) => {
    setConfirmId(null);
    setEditId(s.user_id);
    setEdit({ assigned_cart_id: s.assigned_cart_id ?? "", password: "" });
    setEditErr("");
  };
  const saveEdit = async (s) => {
    setEditErr("");
    const body = {};
    if (edit.assigned_cart_id && edit.assigned_cart_id !== s.assigned_cart_id)
      body.assigned_cart_id = edit.assigned_cart_id;
    if (edit.password) body.password = edit.password;
    if (!Object.keys(body).length) return setEditId(null);
    setBusyId(s.user_id);
    try {
      const r = await api(EP.staffAccount(s.user_id), {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setList((l) => l.map((x) => (x.user_id === s.user_id ? r.staff : x)));
      setNotice(
        `Perubahan akun ${s.full_name} tersimpan${r.password_changed ? " (kata sandi diganti)" : ""}.`,
      );
      setEditId(null);
      onChanged?.();
    } catch (err) {
      setEditErr(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Reveal className="mt-4 min-w-0">
      <section className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/60">
        {/* ── Kepala: espresso gelap dengan cahaya amber, senada hero customer ── */}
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
                Akun staf
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-espresso-muted">
                Daftarkan pegawai baru agar bisa masuk ke portal staf, atau
                hapus akun yang tidak dipakai.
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
              {open ? "Tutup form" : "Daftarkan staf"}
            </button>
          </div>

          <dl className="mt-5 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-2.5">
            {[
              ["users", "Total akun", "Total", stats.total],
              ["truck", "Sudah bertugas", "Bertugas", stats.assigned],
              ["pin", "Belum ditugaskan", "Menunggu", stats.free],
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
                    {list ? v : "–"}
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

          {delErr && (
            <p
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-2xl bg-red-soft px-3.5 py-3 text-[13px] font-semibold text-red"
            >
              <Icon name="alert" size={18} className="mt-px" />
              <span>{delErr}</span>
            </p>
          )}

          {/* ── Form tambah staf ── */}
          <Collapse open={open}>
            <form
              onSubmit={submit}
              className="mb-5 rounded-2xl border border-amber/25 bg-linear-to-br from-amber-soft/70 via-cream to-cream p-4 sm:p-5"
            >
              <p className="mb-4 flex items-center gap-2 font-display text-lg text-espresso">
                <span className="grid size-8 place-items-center rounded-xl bg-gradient-amber text-espresso shadow-cta">
                  <Icon name="user" size={16} />
                </span>
                Pegawai baru
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nama lengkap" icon="user">
                  <input
                    className={inputBase}
                    value={form.full_name}
                    onChange={onName}
                    maxLength={80}
                    required
                    autoComplete="off"
                    placeholder="mis. Adlan Hakim"
                  />
                </Field>
                <Field
                  label="Username"
                  icon="qr"
                  hint="Dipakai untuk login. Terisi otomatis dari nama, boleh diubah."
                >
                  <input
                    className={inputBase}
                    value={form.username}
                    onChange={(e) => {
                      setUserTouched(true);
                      setField("username")(e);
                    }}
                    minLength={3}
                    maxLength={40}
                    pattern="[A-Za-z0-9._\-]+"
                    title="Huruf, angka, titik, garis bawah, strip"
                    required
                    autoComplete="off"
                    placeholder="adlan.hakim"
                  />
                </Field>
                <div>
                  <Field label="Kata sandi awal" icon="lock">
                    <PasswordInput
                      value={form.password}
                      onChange={setField("password")}
                      placeholder="Minimal 8 karakter"
                      required
                    />
                  </Field>
                  <StrengthMeter pw={form.password} />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, password: makePassword() }))
                    }
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-deep hover:underline focus-visible:outline-2 focus-visible:outline-amber"
                  >
                    <Icon name="sparkles" size={14} />
                    Buatkan sandi acak
                  </button>
                </div>
                <Field label="Gerobak tugas" icon="truck">
                  <CartSelect
                    value={form.assigned_cart_id}
                    onChange={setField("assigned_cart_id")}
                    options={cartOptions}
                    required
                  />
                  <Icon
                    name="chevronDown"
                    size={16}
                    className="pointer-events-none absolute right-3 text-muted"
                  />
                </Field>
              </div>

              {dbCarts && !cartOptions.length && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red"
                >
                  Tabel gerobak di database masih kosong. Minta tim backend
                  menjalankan seed data gerobak (CRT-00 sampai CRT-04).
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
                  {saving ? "Menyimpan…" : "Simpan akun"}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  className="min-h-11 rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
                >
                  Batal
                </button>
              </div>
            </form>
          </Collapse>

          {/* ── Pencarian (muncul bila staf cukup banyak) ── */}
          {list && list.length > 4 && (
            <div className="mb-3 flex items-center rounded-xl bg-cream px-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-amber">
              <Icon name="search" size={16} className="text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari nama atau username…"
                aria-label="Cari akun staf"
                className="min-h-10 w-full bg-transparent px-2.5 text-sm focus:outline-none"
              />
            </div>
          )}

          {loadErr && (
            <p
              role="alert"
              className="rounded-xl bg-red-soft px-3 py-2.5 text-sm text-red"
            >
              Gagal memuat akun staf: {loadErr}
            </p>
          )}
          {!list && !loadErr && (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-[4.5rem] animate-pulse rounded-2xl bg-black/5"
                />
              ))}
            </div>
          )}
          {list && !list.length && (
            <div className="rounded-2xl border border-dashed border-line bg-cream/60 px-4 py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-soft text-amber-deep">
                <Icon name="users" size={22} />
              </span>
              <p className="mt-3 font-display text-lg text-espresso">
                Belum ada akun staf
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted">
                Tambahkan barista pertama agar mereka bisa membuka shift dan
                mencatat penjualan.
              </p>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="bg-gradient-amber mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-espresso shadow-cta"
              >
                <Icon name="plus" size={16} /> Daftarkan staf
              </button>
            </div>
          )}
          {shown && list.length > 0 && !shown.length && (
            <p className="py-8 text-center text-sm text-muted">
              Tidak ada akun yang cocok dengan “{q}”.
            </p>
          )}

          {/* ── Daftar staf ── */}
          {shown && shown.length > 0 && (
            <ul className="space-y-2.5">
              {shown.map((s) => {
                const isEdit = editId === s.user_id;
                const isDel = confirmId === s.user_id;
                const busy = busyId === s.user_id;
                return (
                  <li
                    key={s.user_id}
                    className={`rounded-2xl border bg-white transition-all duration-300 ${isEdit ? "border-amber/50 shadow-card ring-4 ring-amber/10" : isDel ? "border-red/40 bg-red-soft/40" : "border-line hover:border-amber/40 hover:shadow-card"}`}
                  >
                    <div className="grid gap-3 p-3.5 sm:flex sm:items-center sm:gap-4 sm:p-4">
                      <div className="flex min-w-0 items-center gap-3 sm:flex-1">
                        <span
                          aria-hidden="true"
                          style={avatarOf(s.full_name)}
                          className="grid size-12 shrink-0 place-items-center rounded-2xl font-display text-lg text-white shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18)]"
                        >
                          {initials(s.full_name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 sm:justify-start">
                            <p className="truncate font-display text-[1.05rem] leading-tight text-espresso">
                              {s.full_name}
                            </p>
                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-soft px-2 py-0.5 text-[11.5px] font-semibold text-emerald">
                              <span className="size-1.5 rounded-full bg-emerald" />
                              Aktif
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <CopyChip text={s.username}>@{s.username}</CopyChip>
                            <span className="truncate text-[11.5px] tabular-nums text-muted">
                              {s.user_id}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div
                        className={`flex min-w-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold sm:rounded-full sm:py-1 ${s.assigned_cart_id ? "bg-amber-soft text-amber-deep" : "bg-sand text-muted"}`}
                      >
                        <Icon name="truck" size={14} />
                        <span className="truncate">
                          {s.assigned_cart_id
                            ? cartName(s.assigned_cart_id, s.cart_name)
                            : "Belum ditugaskan"}
                        </span>
                      </div>

                      {isDel ? (
                        <div className="anim-rise flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                          <span className="text-[13px] font-semibold text-red">
                            Hapus akun {s.full_name}?
                          </span>
                          <span className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => remove(s)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-red px-3.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red"
                            >
                              <Icon name="trash" size={14} />
                              {busy ? "Menghapus…" : "Ya, hapus"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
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
                              isEdit ? setEditId(null) : startEdit(s)
                            }
                            aria-expanded={isEdit}
                            className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-amber sm:flex-none ${isEdit ? "bg-espresso text-cream ring-espresso" : "bg-white text-espresso ring-line hover:bg-sand"}`}
                          >
                            <Icon name="edit" size={14} />
                            {isEdit ? "Tutup" : "Ubah"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditId(null);
                              setConfirmId(s.user_id);
                            }}
                            aria-label={`Hapus akun ${s.full_name}`}
                            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-semibold text-espresso ring-1 ring-line transition-colors hover:bg-red-soft hover:text-red hover:ring-red/30 focus-visible:outline-2 focus-visible:outline-amber sm:flex-none"
                          >
                            <Icon name="trash" size={14} />
                            Hapus
                          </button>
                        </div>
                      )}
                    </div>

                    <Collapse open={isEdit}>
                      <div className="mx-3.5 mb-3.5 grid gap-4 rounded-xl bg-cream p-3.5 sm:mx-4 sm:mb-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
                        <Field label="Pindah ke gerobak" icon="truck">
                          <CartSelect
                            value={edit.assigned_cart_id}
                            onChange={(e) =>
                              setEdit((x) => ({
                                ...x,
                                assigned_cart_id: e.target.value,
                              }))
                            }
                            options={cartOptions}
                          />
                          <Icon
                            name="chevronDown"
                            size={16}
                            className="pointer-events-none absolute right-3 text-muted"
                          />
                        </Field>
                        <div>
                          <Field
                            label="Reset kata sandi"
                            icon="lock"
                            hint="Kosongkan jika tidak ingin mengubah."
                          >
                            <PasswordInput
                              value={edit.password}
                              onChange={(e) =>
                                setEdit((x) => ({
                                  ...x,
                                  password: e.target.value,
                                }))
                              }
                              placeholder="Sandi baru"
                            />
                          </Field>
                          {edit.password && (
                            <StrengthMeter pw={edit.password} />
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => saveEdit(s)}
                          className="bg-gradient-amber inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-espresso shadow-cta transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50 sm:mt-[1.65rem] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                        >
                          <Icon name="check" size={16} />
                          {busy ? "Menyimpan…" : "Simpan"}
                        </button>
                        {editErr && (
                          <p
                            role="alert"
                            className="flex items-start gap-2 rounded-xl bg-red-soft px-3 py-2 text-xs font-semibold text-red sm:col-span-3"
                          >
                            <Icon name="alert" size={15} className="mt-px" />
                            {editErr}
                          </p>
                        )}
                      </div>
                    </Collapse>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </Reveal>
  );
}
