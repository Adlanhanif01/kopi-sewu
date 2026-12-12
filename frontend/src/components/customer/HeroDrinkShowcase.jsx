import { useEffect, useMemo, useRef, useState } from "react";
import CupArt from "./CupArt.jsx";
import Icon from "../Icon.jsx";
import BrandMark from "../BrandMark.jsx";
import { rupiah } from "../../lib/format.js";

const INTERVAL_MS = 4200;
// Strip thumbnail: lebar item & jarak (px). Lebar strip dibulatkan ke kelipatan item
// supaya yang terlihat selalu utuh, sisanya digeser (snap per item).
const THUMB = 44;
const GAP = 8;
const STEP = THUMB + GAP;
const PAD = 4;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * Menulis --e (progres masuk layar) dan --d (jarak dari tengah layar) ke elemen panggung
 * setiap kali halaman di-scroll. CSS (.stage-*) yang menerjemahkannya jadi gerak:
 * gelas naik, membesar, dan miring-lurus saat panggung muncul di HP.
 */
function useScrollStage(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--e", "1");
      el.style.setProperty("--d", "0");
      return undefined;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const e = clamp((vh * 0.82 - r.top) / (vh * 0.55), 0, 1);
      const d = clamp((r.top + r.height / 2 - vh / 2) / vh, -1, 1);
      el.style.setProperty("--e", e.toFixed(3));
      el.style.setProperty("--d", d.toFixed(3));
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

/**
 * Panggung minuman promo di hero: foto dari DB bergantian (crossfade) di dalam bingkai
 * lengkung seperti jendela gerobak. Ketuk gelas / label untuk membuka detail menu.
 * Tanpa foto, kembali ke ilustrasi CupArt.
 */
export default function HeroDrinkShowcase({ menus = [], onSelectMenu }) {
  const stageRef = useRef(null);
  const [failed, setFailed] = useState(() => new Set());
  const [loaded, setLoaded] = useState(() => new Set());
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useScrollStage(stageRef);

  // Hanya cup yang tersedia & punya foto (botolan tidak ikut agar tampilan seragam)
  const slides = useMemo(
    () =>
      menus.filter(
        (m) =>
          m.unit_type === "cup" &&
          m.is_available &&
          m.image_url &&
          !failed.has(m.menu_id),
      ),
    [menus, failed],
  );

  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (slides.length < 2 || paused || reduceMotion) return undefined;
    const t = setInterval(
      () => setIndex((i) => (i + 1) % slides.length),
      INTERVAL_MS,
    );
    return () => clearInterval(t);
  }, [slides.length, paused, reduceMotion]);

  const current = slides.length ? index % slides.length : 0;
  const next = slides.length > 1 ? (current + 1) % slides.length : -1;
  const active = slides[current];

  const rowRef = useRef(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setAvail(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Berapa thumbnail utuh yang muat; lebar strip = kelipatan itu (tidak ada yang separuh)
  const fit = Math.max(1, Math.floor((avail - PAD * 2 + GAP) / STEP));
  const visible = Math.min(fit, slides.length || 1);
  const rowWidth = visible * STEP - GAP + PAD * 2;

  // Geser strip ke "halaman" yang memuat thumbnail aktif (hanya bila belum terlihat utuh)
  useEffect(() => {
    const row = rowRef.current;
    if (!row || visible < 1) return;
    const first = Math.round(row.scrollLeft / STEP);
    if (current < first || current >= first + visible) {
      row.scrollTo({
        left: Math.floor(current / visible) * visible * STEP,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }
  }, [current, visible, reduceMotion]);

  const go = (dir) =>
    setIndex((i) =>
      slides.length ? (i + dir + slides.length) % slides.length : 0,
    );
  const touchX = useRef(null);
  const onTouchStart = (e) => {
    touchX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  };

  const markFailed = (id) =>
    setFailed((s) => (s.has(id) ? s : new Set(s).add(id)));
  const markLoaded = (id) =>
    setLoaded((s) => (s.has(id) ? s : new Set(s).add(id)));

  return (
    <div
      ref={stageRef}
      className="stage relative mx-auto w-full max-w-[400px] max-md:max-w-[clamp(10rem,calc(100svh-31rem),100%)] lg:max-w-[460px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKeyDown}
    >
      <div className="stage-parallax relative">
        <div className="relative">
          {/* Kartu kotak membulat: bayangan oranye di belakang memberi kedalaman */}
          <div className="stage-arch-back absolute inset-0 translate-x-2 translate-y-2 rounded-[2rem] bg-gradient-amber opacity-80 sm:translate-x-3 sm:translate-y-3" />

          <div
            className="relative aspect-square overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#fff3e4] to-[#f3d9bc] shadow-float touch-pan-y"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {/* Transform dipasang di tiap <img>, bukan di pembungkus: pembungkus bertransform
                memutus mix-blend-multiply sehingga latar putih foto tidak melebur ke bingkai. */}
            <div className="absolute inset-0">
              {!active ? (
                <CupArt className="stage-cup absolute inset-0 m-auto h-[68%]" />
              ) : (
                <>
                  {!loaded.has(active.menu_id) && (
                    <CupArt className="stage-cup absolute inset-0 m-auto h-[62%] opacity-50" />
                  )}
                  {slides.map((m, i) =>
                    i === current || i === next ? (
                      <img
                        key={m.menu_id}
                        src={m.image_url}
                        alt={i === current ? m.menu_name : ""}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        draggable="false"
                        onLoad={() => markLoaded(m.menu_id)}
                        onError={() => markFailed(m.menu_id)}
                        className={`stage-img absolute inset-0 size-full object-contain px-6 pb-10 pt-10 mix-blend-multiply transition-opacity duration-700 sm:px-8 ${
                          i === current && loaded.has(m.menu_id)
                            ? "opacity-100"
                            : "opacity-0"
                        }`}
                      />
                    ) : null,
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Harga & tombol detail: di HP di bawah gambar, di layar lebar menempel di sudut kanan bawah */}
        {active && (
          <button
            key={active.menu_id}
            type="button"
            onClick={() => onSelectMenu?.(active)}
            aria-live="polite"
            className="stage-chip relative mx-auto mt-4 flex w-fit max-w-full items-center gap-3 rounded-full bg-white/10 py-2 pl-5 pr-2 ring-1 ring-white/15 md:absolute md:bottom-0 md:right-0 md:mt-0 md:max-w-[66%] md:rounded-none md:rounded-br-[2rem] md:rounded-tl-[1.5rem] md:bg-espresso md:py-3 md:pr-4 md:ring-0 text-left transition active:brightness-110 focus-visible:outline-2 focus-visible:outline-amber focus-visible:-outline-offset-2"
          >
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[13px] font-semibold text-espresso-muted">
                {active.menu_name}
              </span>
              <span className="block text-[15px] font-extrabold tabular-nums text-amber">
                {rupiah(active.price)}
              </span>
            </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-amber text-white">
              <Icon name="arrowRight" size={15} />
            </span>
          </button>
        )}

        <BrandMark
          size={112}
          className="pointer-events-none absolute -bottom-4 -left-3 max-md:hidden size-[84px] drop-shadow-lg sm:-bottom-5 sm:-left-5 sm:size-[104px]"
        />
      </div>

      {/* Daftar minuman bergambar: scroll horizontal per item. Lebar strip pas kelipatan
          thumbnail, jadi yang tampil selalu utuh; sisanya digeser. */}
      {slides.length > 1 && (
        <div
          ref={rowRef}
          className="no-scrollbar mx-auto mt-5 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain py-2"
          style={{
            width: rowWidth,
            maxWidth: "100%",
            gap: GAP,
            paddingInline: PAD,
            scrollPaddingInline: PAD,
          }}
          role="group"
          aria-label="Pilih minuman promo"
        >
          {slides.map((m, i) => (
            <button
              key={m.menu_id}
              type="button"
              aria-label={`Tampilkan ${m.menu_name}`}
              aria-pressed={i === current}
              onClick={() => setIndex(i)}
              style={{ width: THUMB, height: THUMB }}
              className={`shrink-0 snap-start overflow-hidden rounded-full bg-[#f3d9bc] transition focus-visible:outline-2 focus-visible:outline-amber ${
                i === current
                  ? "ring-2 ring-amber ring-offset-2 ring-offset-[#3a2520]"
                  : "opacity-70 hover:opacity-100"
              }`}
            >
              <img
                src={m.image_url}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                draggable="false"
                className="size-full object-cover mix-blend-multiply"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
