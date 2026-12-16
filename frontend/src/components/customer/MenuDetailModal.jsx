import { useEffect } from "react";
import Icon from "../Icon.jsx";
import MenuImage from "../staff/MenuImage.jsx";
import { rupiah } from "../../lib/format.js";

const UNIT_LABEL = { cup: "cup", botol: "botol" };

export default function MenuDetailModal({ menu, onClose }) {
  useEffect(() => {
    if (!menu) return;
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [menu, onClose]);

  if (!menu) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-dark/55 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={menu.menu_name}
        onClick={(e) => e.stopPropagation()}
        className="anim-sheet pb-safe max-h-[92dvh] w-full overflow-y-auto rounded-t-[2rem] bg-white shadow-float sm:max-w-lg sm:rounded-[2rem]"
      >
        <div className="relative">
          <MenuImage
            name={menu.menu_name}
            category={menu.category}
            src={menu.image_url}
            className="sm:aspect-[16/9]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute right-3 top-3 grid size-10 place-items-center rounded-xl bg-white/90 text-espresso shadow-card focus-visible:outline-2 focus-visible:outline-amber"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[11px] font-bold text-amber-deep">
            {menu.category}
          </span>
          <h3 className="mt-2 text-2xl text-espresso">{menu.menu_name}</h3>
          <p className="mt-0.5 text-lg font-extrabold tabular-nums text-amber-deep">
            {rupiah(menu.price)}{" "}
            <span className="text-xs font-medium text-muted">
              / {UNIT_LABEL[menu.unit_type] ?? menu.unit_type}
            </span>
          </p>
          <p
            className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              menu.is_available
                ? "bg-emerald-soft text-emerald"
                : "bg-sand text-muted"
            }`}
          >
            <Icon name="checkCircle" size={13} />
            {menu.is_available ? "Tersedia hari ini" : "Sedang habis"}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Pemesanan dilakukan langsung di lokasi gerobak kepada barista kami.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="bg-gradient-espresso mt-6 h-12 w-full rounded-full text-[15px] font-bold text-cream shadow-card transition active:scale-[.98] focus-visible:outline-2 focus-visible:outline-amber"
          >
            Tutup Informasi
          </button>
        </div>
      </div>
    </div>
  );
}
