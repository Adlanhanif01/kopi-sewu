import Icon from "../Icon.jsx";
import SectionHead from "./SectionHead.jsx";
import { smoothScrollTo } from "../../lib/smoothScroll";

const STEPS = [
  {
    icon: "pin",
    title: "Cek gerobak yang buka",
    desc: "Lihat gerobak terdekat yang sedang mangkal beserta patokan lokasinya.",
  },
  {
    icon: "coffee",
    title: "Datang dan pilih racikan",
    desc: "Hampiri gerobak dan pesan menu favoritmu langsung ke barista.",
  },
  {
    icon: "wallet",
    title: "Bayar tunai atau QRIS",
    desc: "Bayar di tempat dengan uang tunai atau scan QRIS.",
  },
];

export default function VisitGuideSection() {
  return (
    <div id="cara-jajan" className="relative isolate scroll-mt-24">
      {/* Lanjutan latar hangat dari katalog menu, terus ke footer */}
      <div
        aria-hidden="true"
        className="menu-band-lanjut pointer-events-none absolute inset-0 -z-10"
      />
      <section className="mx-auto max-w-[1120px] px-4 pb-10 pt-8 sm:px-6 sm:pb-14 sm:pt-12">
        <SectionHead
          title="Tiga langkah, langsung ngopi"
          subtitle="Tidak perlu akun atau pesan lewat aplikasi."
        />
        <ol className="grid gap-3 md:grid-cols-3 md:gap-5">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="flex gap-4 rounded-3xl bg-white p-5 shadow-card md:flex-col md:gap-5 md:p-6"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-soft text-amber-deep">
                <Icon name={s.icon} size={22} />
              </span>
              <div>
                <h3 className="text-lg leading-snug text-espresso">
                  <span className="text-amber-deep">{i + 1}.</span> {s.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {s.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <div className="bg-gradient-espresso relative isolate mt-5 overflow-hidden rounded-3xl p-5 text-cream shadow-float sm:mt-6 sm:p-7 md:flex md:items-center md:justify-between md:gap-6">
          <div className="dots-light pointer-events-none absolute inset-0 -z-10 opacity-60" />
          <div className="pointer-events-none absolute -right-16 -top-16 -z-10 size-56 rounded-full bg-amber/25 blur-3xl" />
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-amber ring-1 ring-white/10">
              <Icon name="pin" size={22} />
            </span>
            <div className="min-w-0">
              <h3 className="text-xl leading-snug text-cream sm:text-2xl">
                Gerobak mana yang buka?
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-espresso-muted">
                Lihat posisi gerobak terdekat di peta, langsung dari rider.
              </p>
            </div>
          </div>
          <a
            href="#lokasi-gerobak"
            onClick={(e) => smoothScrollTo(e, "lokasi-gerobak")}
            className="bg-gradient-amber mt-5 inline-flex h-12 w-full shrink-0 items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-bold text-white shadow-cta transition active:scale-[.97] focus-visible:outline-2 focus-visible:outline-amber md:mt-0 md:w-auto"
          >
            <Icon name="navigation" size={18} />
            Lihat gerobak
          </a>
        </div>
      </section>
    </div>
  );
}
