import { useEffect, useState } from "react";
import BrandMark from "../BrandMark.jsx";
import { smoothScrollTo } from "../../lib/smoothScroll";

const NAV_ITEMS = [
  { id: "lokasi-gerobak", label: "Lokasi" },
  { id: "katalog-menu", label: "Menu" },
  { id: "cara-jajan", label: "Cara Jajan" },
];

export default function CustomerNavbar({ activeCartCount, totalCartCount }) {
  const [activeSection, setActiveSection] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const known = totalCartCount > 0;
  const open = activeCartCount > 0;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
      const pos = window.scrollY + 140;
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (el && pos >= el.offsetTop && pos < el.offsetTop + el.offsetHeight) {
          setActiveSection(item.id);
          return;
        }
      }
      setActiveSection("");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toTop = (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.history.pushState(null, "", window.location.pathname);
  };

  return (
    <header className="pt-safe sticky top-0 z-40 px-3 pt-3 xs:px-4 sm:px-6">
      <div
        className={`glass mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-2 rounded-full pl-3 pr-2 transition-shadow duration-300 sm:h-16 sm:pl-4 ${
          scrolled ? "shadow-float" : "shadow-card"
        }`}
      >
        <a
          href="#"
          onClick={toTop}
          className="flex min-w-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-amber"
        >
          <BrandMark size={34} className="rounded-[10px]" />
          <span className="truncate font-display text-[17px] font-bold tracking-tight text-espresso">
            Kopi Sewu
          </span>
        </a>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const on = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => smoothScrollTo(e, item.id)}
                className={`rounded-full px-4 py-2 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-amber ${
                  on
                    ? "bg-espresso text-cream"
                    : "text-muted hover:bg-sand hover:text-espresso"
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <a
          href="#lokasi-gerobak"
          onClick={(e) => smoothScrollTo(e, "lokasi-gerobak")}
          className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold focus-visible:outline-2 focus-visible:outline-amber ${
            open ? "bg-emerald-soft text-emerald" : "bg-sand text-muted"
          }`}
        >
          <span
            className={`size-2 rounded-full ${
              open ? "animate-pulse bg-emerald" : "bg-muted/50"
            }`}
          />
          {!known ? (
            "Cek gerobak"
          ) : open ? (
            <>
              <span className="xs:hidden">{activeCartCount} buka</span>
              <span className="hidden xs:inline">
                {activeCartCount} gerobak buka
              </span>
            </>
          ) : (
            "Semua tutup"
          )}
        </a>
      </div>
    </header>
  );
}
