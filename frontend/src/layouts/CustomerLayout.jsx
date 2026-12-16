import CustomerNavbar from "../components/customer/CustomerNavbar.jsx";
import CustomerBottomNav from "../components/customer/CustomerBottomNav.jsx";
import BrandMark from "../components/BrandMark.jsx";
import Icon from "../components/Icon.jsx";
import { Link } from "react-router-dom";
import { OPERATIONAL_INFO } from "../lib/customerData";

export default function CustomerLayout({
  children,
  activeCartCount,
  totalCartCount,
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-cream text-dark">
      <CustomerNavbar
        activeCartCount={activeCartCount}
        totalCartCount={totalCartCount}
      />
      <main className="flex-1">{children}</main>

      <div className="bg-[#f9efe0] px-3 pb-24 pt-6 xs:px-4 sm:px-6 md:pb-6">
        <footer>
          <div className="bg-gradient-espresso relative isolate mx-auto max-w-[1120px] overflow-hidden rounded-[2rem] p-7 text-cream sm:p-10">
            <div className="dots-light pointer-events-none absolute inset-0 -z-10 opacity-60" />
            <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
              <div>
                <div className="flex items-center gap-2.5">
                  <BrandMark
                    size={38}
                    className="rounded-xl ring-1 ring-espresso-line"
                  />
                  <span className="font-display text-xl font-bold">
                    Kopi Sewu
                  </span>
                </div>
                <p className="mt-3 max-w-xs text-sm leading-relaxed text-espresso-muted">
                  Setiap cup, cerita baru. Kopi keliling Kota Batam lokasi
                  diperbarui langsung oleh rider.
                </p>
              </div>
              <div>
                <h4 className="text-sm font-bold text-cream">
                  Jam & pembayaran
                </h4>
                <ul className="mt-3 space-y-2 text-sm text-espresso-muted">
                  <li className="flex items-center gap-2">
                    <Icon name="clock" size={15} /> {OPERATIONAL_INFO.hours}
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="wallet" size={15} />{" "}
                    {OPERATIONAL_INFO.paymentMethods}
                  </li>
                </ul>
              </div>
              <div>
                <h4 className="text-sm font-bold text-cream">Untuk tim</h4>
                <Link
                  to="/login"
                  className="mt-3 inline-flex h-10 items-center gap-2 rounded-full border border-espresso-line bg-espresso-raised px-4 text-[13px] font-semibold transition-colors hover:border-amber"
                >
                  <Icon name="login" size={15} className="text-amber" /> Portal
                  staf
                </Link>
              </div>
            </div>
            <p className="mt-8 border-t border-white/10 pt-5 text-xs text-espresso-muted">
              © {new Date().getFullYear()} Kopi Sewu Batam
            </p>
          </div>
        </footer>
      </div>

      <CustomerBottomNav />
    </div>
  );
}
