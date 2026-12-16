import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";

/** Kartu yang tumbuh menjadi satu layar (shared element), lalu menyusut lagi saat kembali. */
export default function CardScreen({ id, title, detail, children }) {
  const [open, setOpen] = useState(false);
  const move = (v) =>
    document.startViewTransition
      ? document.startViewTransition(() => flushSync(() => setOpen(v)))
      : setOpen(v);
  const shared = {
    viewTransitionName: `card-${id}`,
    viewTransitionClass: "card",
  };

  // Tombol "kembali" di HP menutup layar ini, bukan keluar dari halaman.
  useEffect(() => {
    if (!open) return undefined;
    const back = () => move(false);
    const esc = (e) => e.key === "Escape" && history.back();
    document.body.style.overflow = "hidden";
    addEventListener("popstate", back);
    addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = "";
      removeEventListener("popstate", back);
      removeEventListener("keydown", esc);
    };
  }, [open]);

  const show = () => {
    history.pushState({ ...history.state, screen: id }, "");
    move(true);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Buka rincian ${title}`}
      className="min-w-0 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-amber [&>*]:h-full"
      style={open ? undefined : shared}
      onClick={(e) => !open && !e.target.closest("button") && show()}
      onKeyDown={(e) =>
        !open && e.key === "Enter" && e.target === e.currentTarget && show()
      }
    >
      {children}
      {open &&
        createPortal(
          <section
            role="dialog"
            aria-modal="true"
            aria-label={title}
            style={shared}
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-50 overflow-y-auto bg-cream text-dark lg:left-60"
          >
            <header className="pt-safe sticky top-0 bg-dark text-cream">
              <div className="flex items-center gap-3 px-4 py-2">
                <button
                  autoFocus
                  type="button"
                  onClick={() => history.back()}
                  className="min-h-11 rounded-xl bg-white/10 px-4 text-sm font-semibold"
                >
                  Kembali
                </button>
                <h2 className="font-display text-lg">{title}</h2>
              </div>
            </header>
            <div className="mx-auto max-w-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:p-8">
              {detail}
            </div>
          </section>,
          document.body,
        )}
    </div>
  );
}

export function DailyList({ rows = [], format, field }) {
  if (!rows.length) return <p>Belum ada transaksi pada periode ini.</p>;
  return (
    <ul className="divide-y divide-black/5 rounded-2xl bg-white px-4">
      {[...rows].reverse().map((d) => (
        <li key={d.date} className="flex justify-between gap-3 py-3 text-sm">
          <span>
            {d.date}
            {d.weather === "Hujan" ? ", hujan" : ""}
          </span>
          <b>{format(d[field])}</b>
        </li>
      ))}
    </ul>
  );
}
