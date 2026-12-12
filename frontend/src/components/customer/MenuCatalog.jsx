import { useEffect, useRef, useState } from "react";
import Icon from "../Icon.jsx";
import MenuImage from "../staff/MenuImage.jsx";
import SectionHead from "./SectionHead.jsx";
import Reveal from "../Reveal.jsx";
import { rupiah } from "../../lib/format.js";

const CATEGORIES = ["Semua", "Kopi", "Non Kopi", "Botolan"];
const UNIT_LABEL = { cup: "Per cup", botol: "Per botol" };

/**
 * Menulis --p (0→1) ke elemen saat bagian ini masuk layar dari bawah. Latar hangat di belakang
 * menu memudar masuk mengikuti scroll, jadi peralihan warna dari bagian atas terasa halus.
 */
function useScrollBand(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--p", "1");
      return undefined;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const p = Math.min(1, Math.max(0, (vh * 0.9 - r.top) / (vh * 0.7)));
      el.style.setProperty("--p", p.toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref]);
}

export default function MenuCatalog({
  menus,
  loading = false,
  error = "",
  onRetry,
  onSelectMenu,
}) {
  const [cat, setCat] = useState("Semua");
  const [q, setQ] = useState("");
  const wrapRef = useRef(null);
  // Kartu yang sudah pernah muncul tidak dianimasikan lagi (mis. saat ganti kategori / cari)
  const seen = useRef(new Set());
  useScrollBand(wrapRef);

  const query = q.toLowerCase();
  const list = menus.filter(
    (m) =>
      (cat === "Semua" || m.category === cat) &&
      m.menu_name.toLowerCase().includes(query),
  );

  return (
    <div
      ref={wrapRef}
      id="katalog-menu"
      className="menu-wrap relative isolate scroll-mt-20"
    >
      {/* Latar hangat selebar layar: memudar masuk dari krem di atas & kembali ke krem di bawah */}
      <div
        aria-hidden="true"
        className="menu-band pointer-events-none absolute inset-0 -z-10"
      />
      <section className="mx-auto max-w-[1120px] px-3 py-14 xs:px-4 sm:px-6 sm:py-20">
        <Reveal>
          <SectionHead
            title="Menu Kopi Sewu Hari Ini"
            subtitle="Pemesanan dilakukan langsung di lokasi gerobak kepada barista kami."
            right={
              <label className="relative block w-full md:w-72">
                <span className="sr-only">Cari menu</span>
                <Icon
                  name="search"
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cari nama menu…"
                  className="h-12 w-full rounded-full border-2 border-line bg-white pl-10 pr-4 text-sm font-semibold text-espresso outline-none placeholder:font-medium placeholder:text-muted/70 focus:border-amber"
                />
              </label>
            }
          />

          <div
            className="no-scrollbar -mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1"
            role="tablist"
            aria-label="Kategori menu"
          >
            {CATEGORIES.map((c) => (
              <button
                key={c}
                role="tab"
                type="button"
                aria-selected={cat === c}
                onClick={() => setCat(c)}
                className={`h-10 shrink-0 rounded-full border-2 px-4 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-amber ${
                  cat === c
                    ? "border-espresso bg-espresso text-cream"
                    : "border-line bg-white text-muted"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </Reveal>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="h-72 animate-pulse rounded-3xl bg-white shadow-card"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-white p-10 text-center shadow-card">
            <p className="text-sm text-muted">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 h-10 rounded-full bg-espresso px-5 text-[13px] font-bold text-cream"
              >
                Coba lagi
              </button>
            )}
          </div>
        ) : list.length === 0 ? (
          <p className="rounded-2xl bg-white p-10 text-center text-sm text-muted shadow-card">
            Menu yang kamu cari tidak ditemukan. Coba kata kunci lain.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {list.map((m, i) => (
              <Reveal
                key={m.menu_id}
                className="reveal-card h-full"
                delay={(i % 3) * 110}
                initial={seen.current.has(m.menu_id)}
                onShown={() => seen.current.add(m.menu_id)}
              >
                <button
                  type="button"
                  onClick={() => onSelectMenu(m)}
                  className={`${m.is_available ? "" : "opacity-60"} group flex h-full w-full flex-col overflow-hidden rounded-3xl bg-white text-left shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-float active:scale-[.99] focus-visible:outline-2 focus-visible:outline-amber`}
                >
                  <div className="relative p-2">
                    <MenuImage
                      name={m.menu_name}
                      category={m.category}
                      src={m.image_url}
                      className="rounded-[1.25rem] [&_svg]:transition-transform [&_svg]:duration-500 group-hover:[&_svg]:scale-110"
                    />
                    {!m.is_available && (
                      <span className="absolute right-4 top-4 inline-flex items-center rounded-full bg-espresso/85 px-2.5 py-1 text-[11px] font-bold text-cream">
                        Habis
                      </span>
                    )}
                    <span className="glass absolute bottom-4 left-4 rounded-full px-3 py-1 text-sm font-extrabold tabular-nums text-espresso">
                      {rupiah(m.price)}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col px-4 pb-4 pt-2">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-amber-deep">
                      {m.category}
                    </span>
                    <h3 className="mt-1 text-[1.15rem] leading-snug text-espresso">
                      {m.menu_name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {UNIT_LABEL[m.unit_type] ?? m.unit_type}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-4">
                      <span className="text-xs font-bold text-espresso">
                        Lihat detail
                      </span>
                      <span className="grid size-9 place-items-center rounded-full bg-sand text-espresso transition-colors group-hover:bg-amber group-hover:text-white">
                        <Icon name="arrowRight" size={16} />
                      </span>
                    </div>
                  </div>
                </button>
              </Reveal>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
