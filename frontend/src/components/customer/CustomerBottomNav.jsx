import { useEffect, useState } from "react";
import Icon from "../Icon.jsx";
import { smoothScrollTo } from "../../lib/smoothScroll";

const ITEMS = [
  ["lokasi-gerobak", "pin", "Lokasi"],
  ["katalog-menu", "coffee", "Menu"],
  ["cara-jajan", "help", "Cara Jajan"],
];

export default function CustomerBottomNav() {
  const [active, setActive] = useState("");
  useEffect(() => {
    const onScroll = () => {
      const pos = window.scrollY + 160;
      const hit = ITEMS.find(([id]) => {
        const el = document.getElementById(id);
        return (
          el && pos >= el.offsetTop && pos < el.offsetTop + el.offsetHeight
        );
      });
      setActive(hit ? hit[0] : "");
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      aria-label="Navigasi cepat"
      className="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-3 md:hidden"
    >
      <div className="pointer-events-auto mx-auto grid max-w-sm grid-cols-3 gap-1 rounded-full bg-espresso/95 p-1.5 shadow-float backdrop-blur-md">
        {ITEMS.map(([id, icon, label]) => {
          const on = active === id;
          return (
            <a
              key={id}
              href={`#${id}`}
              onClick={(e) => smoothScrollTo(e, id, 84)}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-full text-[12px] font-bold transition-all focus-visible:outline-2 focus-visible:outline-amber ${
                on
                  ? "bg-gradient-amber text-white shadow-cta"
                  : "text-espresso-muted"
              }`}
            >
              <Icon name={icon} size={17} />
              {label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
