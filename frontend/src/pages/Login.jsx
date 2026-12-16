import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import BrandMark from "../components/BrandMark.jsx";
import Icon from "../components/Icon.jsx";
import { useAuth } from "../lib/auth.jsx";

const ROLES = [
  ["staff", "Staf Gerobak", "store", "gerobak01@kopisewu.id"],
  ["admin", "Admin / Pemilik", "shield", "pemilik@kopisewu.id"],
];
const REMEMBER_KEY = "ks_remember_id";

const readRemembered = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) ?? "";
  } catch {
    return "";
  }
};
const writeRemembered = (v) => {
  try {
    v
      ? localStorage.setItem(REMEMBER_KEY, v)
      : localStorage.removeItem(REMEMBER_KEY);
  } catch {
    /* penyimpanan diblokir: abaikan */
  }
};

export default function Login() {
  const { user, login, logout } = useAuth();
  const nav = useNavigate();
  const remembered = readRemembered();
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState("staff");
  const [id, setId] = useState(remembered);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);

  if (user)
    return <Navigate to={user.role === "admin" ? "/admin" : "/staf"} replace />;

  const roleIdx = ROLES.findIndex(([k]) => k === role);

  const submit = async (e) => {
    e.preventDefault();
    if (!id.trim() || !pw)
      return setError("Username dan kata sandi wajib diisi.");
    setError("");
    setBusy(true);
    try {
      const u = await login(id.trim(), pw);
      if (u.role !== role) {
        logout();
        setError(
          u.role === "admin"
            ? "Akun ini adalah akun Admin. Pilih tab Admin / Pemilik."
            : "Akun ini adalah akun Staf. Pilih tab Staf Gerobak.",
        );
        return;
      }
      writeRemembered(remember ? id.trim() : "");
      nav(u.role === "admin" ? "/admin" : "/staf");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const input = `h-12 w-full rounded-xl border-2 bg-cream text-[15px] text-espresso outline-none transition-colors placeholder:text-muted/70 focus:border-amber focus:bg-white ${
    error ? "border-red/50" : "border-line"
  }`;

  return (
    <main className="bean-ambience flex min-h-dvh flex-col px-4 pb-5 pt-5 sm:px-8 sm:py-8">
      <div className="flex items-center justify-between text-xs font-semibold text-muted">
        <Link
          to="/"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 transition-colors hover:bg-white/70 hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
        >
          <Icon name="arrowLeft" size={16} />
          Kembali
        </Link>
        <button
          type="button"
          onClick={() => setHelp((v) => !v)}
          aria-expanded={help}
          className="rounded-md px-1 py-1 text-amber-deep hover:underline focus-visible:outline-2 focus-visible:outline-amber"
        >
          Butuh bantuan?
        </button>
      </div>
      {help && (
        <p className="anim-drop mx-auto mt-3 w-full max-w-[440px] rounded-xl bg-amber-soft px-4 py-3 text-xs font-medium text-amber-deep">
          Akun dibuat oleh admin Kopi Sewu. Lupa kata sandi atau belum punya
          akun? Hubungi pemilik/admin untuk reset.
        </p>
      )}

      <div className="flex flex-1 items-center justify-center py-6">
        <form
          onSubmit={submit}
          noValidate
          className="anim-rise w-full max-w-[440px] rounded-3xl bg-white p-5 shadow-card xs:p-6 sm:rounded-[1.75rem] sm:p-9 sm:shadow-float"
        >
          <div className="flex flex-col items-center text-center">
            <BrandMark size={60} className="sm:size-[68px]" />
            <h1 className="mt-4 text-[1.75rem] leading-none tracking-tight text-espresso sm:text-[2.1rem]">
              Kopi Sewu
            </h1>
            <p className="mt-2 text-sm font-medium text-muted">
              Sistem Operasional &amp; Pemantauan Gerobak
            </p>
          </div>

          <div
            role="tablist"
            className="relative mt-7 grid grid-cols-2 gap-1 rounded-xl bg-sand p-1"
          >
            <span
              aria-hidden
              className="absolute inset-y-1 left-1 w-[calc(50%-6px)] rounded-lg bg-white shadow-card transition-transform duration-200 ease-out motion-reduce:transition-none"
              style={{
                transform: `translateX(calc(${roleIdx * 100}% + ${roleIdx * 4}px))`,
              }}
            />
            {ROLES.map(([k, label, icon]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={role === k}
                onClick={() => {
                  setRole(k);
                  setError("");
                }}
                className={`relative flex h-11 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-amber xs:text-sm ${
                  role === k
                    ? "text-espresso"
                    : "text-muted hover:text-espresso"
                }`}
              >
                <Icon name={icon} size={16} />
                {label}
              </button>
            ))}
          </div>

          <label className="mt-6 block">
            <span className="mb-1.5 block text-sm font-semibold text-espresso">
              ID Gerobak / Email
            </span>
            <span className="relative block">
              <Icon
                name="user"
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                value={id}
                onChange={(e) => {
                  setId(e.target.value);
                  setError("");
                }}
                placeholder={ROLES[roleIdx][3]}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                inputMode="email"
                aria-invalid={!!error}
                className={`${input} pl-10 pr-3`}
              />
            </span>
          </label>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-sm font-semibold text-espresso">
              Kata Sandi
            </span>
            <span className="relative block">
              <Icon
                name="lock"
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type={show ? "text" : "password"}
                value={pw}
                onChange={(e) => {
                  setPw(e.target.value);
                  setError("");
                }}
                placeholder="••••••••"
                autoComplete="current-password"
                aria-invalid={!!error}
                className={`${input} pl-10 pr-12`}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={
                  show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                }
                aria-pressed={show}
                className="absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-sand hover:text-espresso focus-visible:outline-2 focus-visible:outline-amber"
              >
                <Icon name={show ? "eyeOff" : "eye"} size={18} />
              </button>
            </span>
          </label>

          <div className="mt-4 flex items-center justify-between gap-3 text-xs">
            <label className="flex min-h-9 cursor-pointer items-center gap-2 font-medium text-muted">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="size-4 accent-amber"
              />
              Ingat saya
            </label>
            <button
              type="button"
              onClick={() => setHelp(true)}
              className="min-h-9 font-semibold text-amber-deep hover:underline focus-visible:outline-2 focus-visible:outline-amber"
            >
              Lupa kata sandi?
            </button>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="bg-gradient-amber mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-bold text-white shadow-cta transition hover:brightness-105 active:scale-[.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            {busy ? (
              <>
                <span
                  className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                  aria-hidden
                />
                Memeriksa…
              </>
            ) : (
              "Masuk Sekarang"
            )}
          </button>

          {error && (
            <div
              role="alert"
              className="anim-drop mt-4 flex items-start gap-2.5 rounded-xl border border-red/25 bg-red-soft px-3.5 py-3 text-sm font-medium text-red"
            >
              <Icon name="alert" size={16} className="mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </form>
      </div>

      <p className="text-center text-xs text-muted">
        © 2026 Kopi Sewu · Gerobak kopi keliling Batam
      </p>
    </main>
  );
}
