import { useEffect, useId, useRef, useState } from "react";
import Icon from "../Icon.jsx";

/**
 * Istilah + tombol (i). Ketuk/klik untuk membaca arti istilah dengan bahasa sehari-hari.
 * Dipakai di label KPI & judul kartu (bukan di header tabel yang bisa terpotong overflow).
 */
export function Term({ children, hint, className = "" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const away = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span
      ref={ref}
      className={`relative inline-flex items-center gap-1 ${className}`}
    >
      {children}
      <button
        type="button"
        aria-label={`Apa arti ${typeof children === "string" ? children : "istilah ini"}?`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className="grid size-6 shrink-0 place-items-center rounded-full opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-amber"
      >
        <Icon name="info" size={14} />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute left-0 top-full z-30 mt-1 w-60 max-w-[75vw] rounded-xl bg-white p-3 text-xs font-medium normal-case leading-relaxed tracking-normal text-espresso shadow-float ring-1 ring-line"
        >
          {hint}
        </span>
      )}
    </span>
  );
}

const KEY = (id) => `ks_help_${id}`;

/**
 * Panduan singkat "Cara membaca halaman ini". Terbuka saat pertama kali dilihat,
 * lalu ingat pilihan pemilik (tutup/buka) per halaman.
 */
export function HowToRead({
  id,
  title = "Cara membaca halaman ini",
  children,
}) {
  const [open, setOpen] = useState(() => {
    // Pilihan tersimpan menang. Belum pernah dipilih: terbuka di layar lebar, tertutup di HP
    // supaya filter dan angka utama langsung terlihat tanpa menggulir.
    try {
      const saved = localStorage.getItem(KEY(id));
      if (saved !== null) return saved !== "0";
    } catch {
      /* abaikan */
    }
    return window.matchMedia("(min-width: 640px)").matches;
  });
  const toggle = (e) => {
    const next = e.currentTarget.open;
    setOpen(next);
    try {
      localStorage.setItem(KEY(id), next ? "1" : "0");
    } catch {
      /* abaikan */
    }
  };
  return (
    <details
      open={open}
      onToggle={toggle}
      className="group mt-4 rounded-2xl bg-amber-soft/70 px-4 py-3 text-sm text-espresso ring-1 ring-amber/20"
    >
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 font-semibold focus-visible:outline-2 focus-visible:outline-amber [&::-webkit-details-marker]:hidden">
        <Icon name="help" size={18} className="text-amber-deep" />
        {title}
        <Icon
          name="chevronDown"
          size={16}
          className="ml-auto text-muted transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="mt-2 space-y-1.5 text-[13px] leading-relaxed">
        {children}
      </div>
    </details>
  );
}
