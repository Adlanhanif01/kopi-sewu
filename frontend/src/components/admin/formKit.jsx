import Icon from "../Icon.jsx";

// Komponen formulir bersama (kartu Akun staf & kartu Kelola gerobak) supaya satu gaya.

export const inputWrap =
  "group relative mt-1.5 flex items-center rounded-xl border border-line bg-white transition focus-within:border-amber focus-within:ring-4 focus-within:ring-amber/15";
export const inputBase =
  "min-h-11 w-full bg-transparent py-2.5 pr-3 text-sm text-espresso placeholder:text-muted/60 focus:outline-none";
export const labelCls = "block text-[13px] font-semibold text-espresso";

export function Field({ label, icon, hint, children, className = "" }) {
  return (
    <label className={`${labelCls} ${className}`}>
      {label}
      <span className={inputWrap}>
        <Icon
          name={icon}
          size={17}
          className="mx-3 text-muted transition-colors group-focus-within:text-amber"
        />
        {children}
      </span>
      {hint && (
        <span className="mt-1 block text-[11.5px] font-normal text-muted">
          {hint}
        </span>
      )}
    </label>
  );
}

// Panel yang membuka/menutup dengan halus (tanpa library animasi).
export function Collapse({ open, children }) {
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
