import { useEffect, useRef, useState } from "react";
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import BrandMark from "../components/BrandMark.jsx";
import Icon from "../components/Icon.jsx";
import AiChatWidget from "../components/ai/AiChatWidget.jsx";
import ErrorBoundary from "../components/ErrorBoundary.jsx";
import {
  Avatar,
  ProfileSheet,
  transition,
} from "../components/admin/Profile.jsx";
import { useAuth } from "../lib/auth.jsx";
import { FilterProvider } from "../lib/filters.jsx";

// `short` = label pendek untuk bilah navigasi bawah di HP.
const NAV = [
  {
    to: "/admin",
    label: "Ringkasan",
    short: "Ringkasan",
    end: true,
    icon: "grid",
  },
  {
    to: "/admin/gerobak",
    label: "Gerobak & Staf",
    short: "Gerobak",
    icon: "truck",
  },
  { to: "/admin/menu", label: "Menu", short: "Menu", icon: "coffee" },
  {
    to: "/admin/transaksi",
    label: "Transaksi",
    short: "Transaksi",
    icon: "receipt",
  },
  {
    to: "/admin/laporan",
    label: "Laporan",
    short: "Laporan",
    icon: "fileText",
  },
];
// Hanya saat `npm run dev`: cek endpoint mana yang sudah live / masih placeholder.
const DEV_NAV = import.meta.env.DEV
  ? [{ to: "/admin/integrasi", label: "Status Integrasi", icon: "plug" }]
  : [];

const initialsOf = (name) =>
  (name || "A")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function SideLink({ n }) {
  return (
    <NavLink
      to={n.to}
      end={n.end}
      className={({ isActive }) =>
        `group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-amber ${
          isActive
            ? "bg-espresso-raised text-cream"
            : "text-cream/65 hover:bg-white/5 hover:text-cream"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute top-2.5 -left-4 h-6 w-1 rounded-r-full bg-amber" />
          )}
          <Icon
            name={n.icon}
            size={18}
            className={
              isActive
                ? "text-amber"
                : "text-cream/50 group-hover:text-cream/80"
            }
          />
          {n.label}
        </>
      )}
    </NavLink>
  );
}

function BottomTab({ n }) {
  return (
    <NavLink
      to={n.to}
      end={n.end}
      className={({ isActive }) =>
        `relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-amber ${
          isActive ? "text-amber" : "text-cream/60 active:text-cream"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-amber" />
          )}
          <Icon name={n.icon} size={21} strokeWidth={isActive ? 2.2 : 1.9} />
          <span>{n.short}</span>
        </>
      )}
    </NavLink>
  );
}

function AccountMenu({ user, onLogout, onEdit, row }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (
        e.type === "keydown"
          ? e.key === "Escape"
          : !ref.current?.contains(e.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className={row ? "relative border-t border-white/10 pt-3" : "relative"}
    >
      <button
        type="button"
        aria-label="Menu akun"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
        className={`focus-visible:outline-2 focus-visible:outline-amber ${row ? "flex w-full items-center gap-3 rounded-2xl border border-espresso-line bg-white/5 p-3 text-left hover:bg-white/10" : "flex min-h-11 items-center gap-2 rounded-xl"}`}
      >
        <Avatar
          user={user}
          initials={initialsOf(user.full_name)}
          className="ks-trigger-avatar size-9"
        />
        {row && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">
              {user.full_name}
            </span>
            <span className="block text-xs text-cream/55">Atur akun</span>
          </span>
        )}
        <span
          aria-hidden="true"
          className={
            row
              ? "text-cream/60"
              : "-order-1 grid size-6 place-items-center rounded-full bg-amber text-dark"
          }
        >
          <svg
            viewBox="0 0 12 12"
            className={`size-3.5 transition-transform ${open !== !!row ? "rotate-180" : ""}`}
          >
            <path
              d="M2 4l4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className={`anim-drop absolute w-60 ${row ? "bottom-full left-0 mb-2" : "top-full right-0 mt-1"} rounded-2xl border border-espresso-line bg-dark p-2 text-cream shadow-float`}
        >
          <p className="truncate px-3 pt-2 pb-1 text-sm font-semibold">
            {user.full_name}
          </p>
          <p className="px-3 pb-2 text-xs text-cream/55">Admin</p>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="flex min-h-11 w-full items-center rounded-xl px-3 text-sm font-semibold text-cream/80 hover:bg-white/5"
          >
            Edit profil
          </button>
          <Link
            role="menuitem"
            to="/"
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-cream/80 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-amber"
          >
            <Icon name="store" size={18} /> Lihat situs pelanggan
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={onLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-cream/80 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-amber"
          >
            <Icon name="logout" size={18} /> Keluar
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [chatOpen, setChatOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const editProfile = (v) => transition(() => setProfileOpen(v));

  // Pindah halaman dari menu = mulai dari atas (layout tidak ikut di-render ulang oleh router).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <Navigate to="/staf" replace />;

  const out = () => {
    logout();
    nav("/login", { replace: true });
  };
  const current =
    [...NAV, ...DEV_NAV].find((n) =>
      n.end ? pathname === n.to : pathname.startsWith(n.to),
    )?.label ?? "Admin";

  return (
    <div className="min-h-dvh bg-cream lg:flex">
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-espresso focus:shadow-float"
      >
        Lewati ke konten
      </a>

      {/* Desktop: sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-dark px-4 py-5 text-cream lg:flex">
        <div className="flex items-center gap-2.5 px-2">
          <BrandMark
            size={38}
            className="rounded-[11px] ring-1 ring-espresso-line"
          />
          <div className="leading-tight">
            <p className="font-display text-xl">Kopi Sewu</p>
            <p className="text-xs font-semibold text-amber">Ruang admin</p>
          </div>
        </div>

        <nav className="mt-8 space-y-1" aria-label="Menu utama">
          {NAV.map((n) => (
            <SideLink key={n.to} n={n} />
          ))}
        </nav>
        {DEV_NAV.length > 0 && (
          <nav
            className="mt-6 space-y-1 border-t border-white/10 pt-4"
            aria-label="Pengembang"
          >
            {DEV_NAV.map((n) => (
              <SideLink key={n.to} n={n} />
            ))}
          </nav>
        )}

        <div className="mt-auto space-y-3">
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="group flex w-full items-center gap-3 rounded-2xl border border-espresso-line bg-espresso-raised p-3 text-left transition-colors hover:border-amber/60 focus-visible:outline-2 focus-visible:outline-amber"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-amber text-white">
              <Icon name="chat" size={20} />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-sm font-bold">Tanya asisten AI</span>
              <span className="mt-0.5 block truncate text-xs text-cream/60">
                Omzet, menu, setoran
              </span>
            </span>
          </button>
          <AccountMenu
            row
            user={user}
            onLogout={out}
            onEdit={() => editProfile(true)}
          />
        </div>
      </aside>

      {profileOpen && <ProfileSheet onClose={() => editProfile(false)} />}

      {/* HP & tablet: bilah atas ringkas */}
      <header className="sticky top-0 z-30 bg-dark text-cream lg:hidden">
        <div className="pt-safe">
          <div className="flex h-14 items-center gap-3 pr-2 pl-4">
            <BrandMark
              size={32}
              className="rounded-[9px] ring-1 ring-espresso-line"
            />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-display text-lg">{current}</p>
              <p className="text-[11px] text-cream/55">
                Kopi Sewu · Ruang admin
              </p>
            </div>
            <AccountMenu
              user={user}
              onLogout={out}
              onEdit={() => editProfile(true)}
            />
          </div>
        </div>
      </header>

      <main
        id="konten"
        tabIndex={-1}
        className="min-w-0 flex-1 px-3 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] outline-none xs:px-4 sm:px-6 lg:px-8 lg:pt-8 lg:pb-28"
      >
        <FilterProvider>
          <div className="mx-auto w-full max-w-[1400px]">
            <ErrorBoundary key={pathname}>
              <Outlet />
            </ErrorBoundary>
          </div>
          <AiChatWidget
            open={chatOpen}
            onOpenChange={setChatOpen}
            userId={user.user_id}
            userName={user.full_name}
          />
        </FilterProvider>
      </main>

      {profileOpen && <ProfileSheet onClose={() => editProfile(false)} />}

      {/* HP & tablet: navigasi bawah (mudah dijangkau ibu jari) */}
      <nav
        aria-label="Menu utama"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-espresso-line bg-dark/95 backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {NAV.map((n) => (
            <BottomTab key={n.to} n={n} />
          ))}
        </div>
      </nav>
    </div>
  );
}
