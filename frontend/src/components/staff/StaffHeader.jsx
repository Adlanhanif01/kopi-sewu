import { useEffect, useState } from "react";
import BrandMark from "../BrandMark.jsx";
import Icon from "../Icon.jsx";

function useOnline() {
  const [on, setOn] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return on;
}

export { useOnline };

export default function StaffHeader({
  cartLabel,
  name,
  onLogout,
  online,
  bell = null,
}) {
  return (
    <header className="bg-gradient-espresso pt-safe sticky top-0 z-30 text-cream">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-3 xs:px-4 sm:h-16 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark
            size={32}
            className="rounded-[9px] ring-1 ring-espresso-line sm:size-9"
          />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[15px] font-bold tracking-tight">
              Kopi Sewu <span className="text-amber">•</span> {cartLabel}
            </div>
            <div className="hidden truncate text-[11px] text-espresso-muted sm:block">
              {name}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!online && (
            <span className="inline-flex h-8 items-center gap-1 rounded-full bg-red px-2.5 text-[11px] font-bold text-white">
              <Icon name="wifiOff" size={14} /> Offline
            </span>
          )}
          {bell}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-espresso-line bg-espresso-raised px-3 text-[13px] font-semibold text-cream transition-colors hover:border-amber focus-visible:outline-2 focus-visible:outline-amber"
          >
            <Icon name="logout" size={16} className="text-amber" /> Keluar
          </button>
        </div>
      </div>
    </header>
  );
}
