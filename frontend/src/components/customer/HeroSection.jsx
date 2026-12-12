import { useEffect, useRef, useState } from "react";
import Icon from "../Icon.jsx";
import HeroCups from "./HeroCups.jsx";
import HeroDrinkShowcase from "./HeroDrinkShowcase.jsx";
import { OPERATIONAL_INFO } from "../../lib/customerData";
import { smoothScrollTo } from "../../lib/smoothScroll";
import { ringkas } from "../../lib/format";

/**
 * Khusus HP: hero jadi dua "halaman" yang ditumpuk. Selama di halaman 1 layar terkunci;
 * sekali geser ke atas, halaman 1 memudar dan halaman 2 muncul (geser ke bawah untuk kembali).
 * Di halaman 2, geser ke atas lagi = scroll biasa ke bagian berikutnya.
 */
function useFadePages() {
  const [paged, setPaged] = useState(false);
  const [page, setPage] = useState(0);
  const pageRef = useRef(0); // dibaca listener tanpa memasang ulang di tengah geseran
  pageRef.current = page;

  useEffect(() => {
    const mq = window.matchMedia(
      "(max-width: 47.99rem) and (min-height: 540px)",
    );
    const sync = () => setPaged(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!paged) return undefined;
    let start = null;
    let used = false; // geseran ini sudah dipakai untuk ganti halaman
    let busyUntil = 0;
    let startedAtTop = false;
    const atTop = () => window.scrollY <= 2;
    const modalOpen = () => document.querySelector('[role="dialog"]');
    // Arah geser yang ganti halaman: atas di halaman 1, bawah di halaman 2
    const flips = (dir) =>
      atTop() &&
      ((pageRef.current === 0 && dir > 0) ||
        (pageRef.current === 1 && dir < 0));
    const flip = () => {
      busyUntil = performance.now() + 700;
      pageRef.current = pageRef.current === 0 ? 1 : 0;
      setPage(pageRef.current);
    };

    const onTouchStart = (e) => {
      used = false;
      startedAtTop = atTop();
      start =
        e.touches.length === 1
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
          : null;
    };
    const onTouchMove = (e) => {
      if (modalOpen()) return;
      if (used || performance.now() < busyUntil) {
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (!start) return;
      const dx = start.x - e.touches[0].clientX;
      const dy = start.y - e.touches[0].clientY;
      if (Math.abs(dx) > Math.abs(dy) || !startedAtTop || !flips(Math.sign(dy)))
        return;
      if (e.cancelable) e.preventDefault();
      if (Math.abs(dy) > 30) {
        used = true;
        flip();
      }
    };
    const onWheel = (e) => {
      if (modalOpen()) return;
      if (performance.now() < busyUntil) {
        e.preventDefault();
        return;
      }
      if (!flips(Math.sign(e.deltaY))) return;
      e.preventDefault();
      flip();
    };
    // Lompat lewat tombol / menu navigasi: halaman 1 dianggap sudah terlewati
    const onScroll = () => {
      if (pageRef.current === 0 && window.scrollY > 40) {
        pageRef.current = 1;
        setPage(1);
      }
    };

    onScroll();
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
    };
  }, [paged]);

  return { paged, page };
}

function Fact({ icon, label, value }) {
  return (
    <div className="flex min-w-0 items-center gap-3 py-3 max-sm:flex-col max-sm:gap-1.5 max-sm:px-1 max-sm:text-center sm:px-4 sm:py-4 lg:gap-2.5 lg:p-0">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-amber ring-1 ring-white/10 max-sm:hidden lg:size-9">
        <Icon name={icon} size={18} />
      </span>
      <div className="min-w-0 leading-tight">
        <div className="text-xs font-medium text-espresso-muted">{label}</div>
        <div className="text-[14px] font-bold text-cream max-sm:text-[12px] lg:whitespace-nowrap lg:text-[13px]">
          {value}
        </div>
      </div>
    </div>
  );
}

function StatusPill({ active, total, loading }) {
  const open = active > 0;
  const text =
    loading && total === 0
      ? "Memeriksa gerobak…"
      : open
        ? `${active} dari ${total} gerobak buka sekarang`
        : "Belum ada gerobak yang buka";
  return (
    <span className="glass-dark inline-flex items-center gap-2 rounded-full py-1.5 pl-2.5 pr-3.5 text-xs font-bold text-cream">
      <span className="relative flex size-2">
        {open && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald opacity-70" />
        )}
        <span
          className={`relative inline-flex size-2 rounded-full ${open ? "bg-emerald" : "bg-espresso-muted/60"}`}
        />
      </span>
      {text}
    </span>
  );
}

export default function HeroSection({
  activeCartCount,
  totalCartCount,
  cartsLoading = false,
  menus = [],
  locStatus = "idle",
  onLocate,
  onSelectMenu,
}) {
  // Harga dari DB: kisaran per cup (botolan dikecualikan agar tidak melebar)
  const cups = menus.filter((x) => x.unit_type === "cup").map((x) => x.price);
  const priceRange = cups.length
    ? `Rp ${ringkas(Math.min(...cups))} – Rp ${ringkas(Math.max(...cups))}`
    : "—";
  const locating = locStatus === "locating";
  const { paged, page } = useFadePages();
  const fade = (n) =>
    paged
      ? `col-start-1 row-start-1 transition-[opacity,translate,visibility] duration-500 ease-out motion-reduce:transition-none ${
          page === n
            ? "visible opacity-100 delay-150"
            : `invisible opacity-0 ${n === 0 ? "-translate-y-6" : "translate-y-6"}`
        }`
      : "";

  return (
    <section className="mx-auto max-w-[1120px] px-3 pt-3 xs:px-4 sm:px-6 sm:pt-4">
      {/* HP: dua kartu terpisah (layar utama penuh, lalu panel minuman).
          Tablet & desktop: keduanya menyatu dalam satu kartu espresso. */}
      <div className="max-md:grid md:bg-gradient-espresso md:relative md:isolate md:overflow-hidden md:rounded-[2rem] md:text-cream md:shadow-float lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] lg:gap-x-10 lg:gap-y-8 lg:p-12">
        <Glow className="hidden md:block" />

        {/* ── Layar utama: judul sampai tombol "Lihat menu" ── */}
        <div
          inert={paged && page !== 0}
          className={`hero-screen flex min-w-0 flex-col max-md:self-start max-md:min-h-[calc(100svh-4.75rem)] max-md:pb-[4.75rem] lg:self-end ${fade(0)}`}
        >
          <div className="hero-card bg-gradient-espresso relative isolate flex flex-1 flex-col overflow-hidden rounded-[2rem] p-5 text-cream shadow-float xs:p-6 sm:p-10 md:overflow-visible md:bg-none md:pb-6 md:shadow-none lg:p-0">
            <Glow className="md:hidden" />

            <div className="anim-rise flex min-w-0 flex-1 flex-col justify-center md:my-auto md:block md:flex-none">
              <div className="self-center md:self-auto">
                <StatusPill
                  active={activeCartCount}
                  total={totalCartCount}
                  loading={cartsLoading}
                />
              </div>

              {/* HP: kipas tiga menu besar, mengisi sisa tinggi layar */}
              <div className="relative mt-4 min-h-[9rem] max-h-[18rem] flex-1 md:hidden [@media(max-height:620px)]:min-h-[6.5rem]">
                <div className="absolute inset-0 flex justify-center">
                  <HeroCups
                    menus={menus}
                    onSelectMenu={onSelectMenu}
                    className="aspect-[5/4] h-full max-w-full"
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 md:mt-5 md:gap-2">
                <h1 className="min-w-0 text-[clamp(1.6rem,8.4vw,2.75rem)] leading-[1.04] tracking-tight sm:text-6xl lg:text-[3.25rem] xl:text-6xl">
                  <span className="block whitespace-nowrap">Setiap cup,</span>
                  <span className="text-gradient-amber block w-fit whitespace-nowrap">
                    cerita baru.
                  </span>
                </h1>
                <HeroCups
                  menus={menus}
                  onSelectMenu={onSelectMenu}
                  className="hidden aspect-[4/5] md:block md:w-48 lg:hidden"
                />
              </div>

              <p className="mt-3 max-w-md md:mt-5 text-[15px] leading-relaxed text-espresso-muted sm:text-base">
                Lihat gerobak mana yang buka sekarang, pilih racikanmu, lalu
                mampir ke barista terdekat.
              </p>

              <div className="hero-actions mt-5 md:mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <button
                  type="button"
                  onClick={onLocate}
                  disabled={locating}
                  className="bg-gradient-amber group inline-flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full pl-5 pr-6 text-[15px] font-bold text-white shadow-cta transition active:scale-[.97] disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-amber"
                >
                  {locating ? (
                    <span className="size-[18px] animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  ) : (
                    <Icon name="navigation" size={18} />
                  )}
                  {locating ? "Mencari lokasimu…" : "Cari gerobak terdekat"}
                </button>
                <a
                  href="#katalog-menu"
                  onClick={(e) => smoothScrollTo(e, "katalog-menu")}
                  className="glass-dark inline-flex h-12 items-center justify-center rounded-full px-6 text-[15px] font-semibold text-cream transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-amber"
                >
                  Lihat menu
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* ── Panel minuman & info: di HP berdiri sendiri di bawah layar utama ── */}
        <div
          id="promo-minuman"
          inert={paged && page !== 1}
          className={`hero-next flex min-w-0 flex-col max-md:self-start max-md:min-h-[calc(100svh-4.75rem)] max-md:pb-[4.75rem] lg:contents ${fade(1)}`}
        >
          <div className="bg-gradient-espresso relative isolate flex flex-1 flex-col justify-center gap-6 overflow-hidden rounded-[2rem] p-5 max-md:gap-4 max-md:py-4 text-cream shadow-float xs:p-6 sm:p-10 md:overflow-visible md:bg-none md:pt-2 md:shadow-none lg:contents">
            <Glow className="md:hidden" />

            <h2 className="text-gradient-amber mx-auto w-fit text-center text-[1.75rem] leading-tight tracking-tight md:hidden">
              Racikan favorit
            </h2>

            {/* Desktop: gambar di kanan, info di bawah teks */}
            <div className="relative min-w-0 px-1 sm:px-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
              <div className="pointer-events-none absolute inset-6 rounded-[2rem] bg-gradient-amber opacity-30 blur-2xl" />
              <HeroDrinkShowcase menus={menus} onSelectMenu={onSelectMenu} />
            </div>

            <div className="grid min-w-0 grid-cols-3 divide-x divide-white/10 rounded-2xl bg-white/[.06] px-1 ring-1 ring-white/10 sm:px-0 lg:col-start-1 lg:row-start-2 lg:flex lg:flex-wrap lg:gap-x-7 lg:gap-y-4 lg:divide-x-0 lg:self-start lg:rounded-none lg:bg-transparent lg:px-0 lg:ring-0 lg:border-t lg:border-white/10 lg:pt-6">
              <Fact
                icon="clock"
                label="Jam buka"
                value={OPERATIONAL_INFO.hours}
              />
              <Fact icon="receipt" label="Harga per cup" value={priceRange} />
              <Fact
                icon="wallet"
                label="Bayar"
                value={OPERATIONAL_INFO.paymentMethods}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Cahaya & titik-titik latar kartu espresso. */
function Glow({ className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${className}`}
    >
      <div className="dots-light absolute inset-0 opacity-60" />
      <div className="absolute -left-24 -top-24 size-[420px] rounded-full bg-amber/20 blur-3xl" />
      <div className="absolute -bottom-32 right-0 size-[420px] rounded-full bg-amber/25 blur-3xl" />
    </div>
  );
}
