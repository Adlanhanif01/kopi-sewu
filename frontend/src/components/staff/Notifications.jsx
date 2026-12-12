import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "../Icon.jsx";
import { Sheet } from "./Overlays.jsx";
import { getNotifications } from "../../lib/staffData.js";

const POLL_MS = 30_000;
const SEEN_MAX = 200;
const storeKey = (uid) => `ks_notif_seen_${uid}`;

const readSeen = (uid) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(storeKey(uid)) ?? "[]"));
  } catch {
    return new Set();
  }
};
const writeSeen = (uid, set) => {
  try {
    localStorage.setItem(
      storeKey(uid),
      JSON.stringify([...set].slice(-SEEN_MAX)),
    );
  } catch {
    /* penyimpanan diblokir: status baca hanya berlaku selama halaman terbuka */
  }
};

/** Teks & gaya untuk satu notifikasi dari server. */
export function describeNotification(n) {
  if (n.kind === "shift_ended") {
    return {
      tone: "amber",
      icon: "clock",
      title: `Shift berakhir pukul ${n.time} WIB`,
      text: n.auto
        ? "Ditutup otomatis pada jam closing karena belum diselesaikan. Transaksi shift ini sudah dikunci."
        : "Shift sudah diselesaikan. Transaksinya sudah dikunci.",
    };
  }
  const edit = n.type === "edit";
  const ok = n.status === "approved";
  return {
    tone: ok ? "green" : "red",
    icon: ok ? "checkCircle" : "x",
    title: `${edit ? "Perubahan" : "Pembatalan"} ${ok ? "disetujui" : "ditolak"} admin`,
    text: `${n.detail}${n.reason ? ` · Alasan Anda: ${n.reason}` : ""}`,
    toast: ok
      ? edit
        ? "Admin menyetujui perubahan transaksi Anda."
        : "Admin menyetujui pembatalan transaksi Anda."
      : edit
        ? "Admin menolak perubahan transaksi Anda."
        : "Admin menolak pembatalan transaksi Anda.",
  };
}

/**
 * Polling pemberitahuan rider. Notifikasi yang belum "dibaca" ditandai di perangkat (localStorage).
 * `onNew(items)` dipanggil hanya untuk notifikasi yang MUNCUL setelah pemuatan pertama.
 */
export function useNotifications(
  userId,
  { enabled = true, onNew, onAuthChange } = {},
) {
  const [items, setItems] = useState([]);
  const [seen, setSeen] = useState(() =>
    userId ? readSeen(userId) : new Set(),
  );
  const known = useRef(null); // id yang sudah pernah diterima halaman ini
  const [authorized, setAuthorized] = useState(null); // izin berjualan gerobak (null = belum tahu)
  const lastAuth = useRef(null);
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;
  const onAuthRef = useRef(onAuthChange);
  onAuthRef.current = onAuthChange;

  const load = useCallback(async () => {
    if (!userId || !enabled) return;
    try {
      const d = await getNotifications();
      const list = d.items ?? [];
      setItems(list);
      if (typeof d.cart_authorized === "boolean") {
        if (lastAuth.current !== null && lastAuth.current !== d.cart_authorized)
          onAuthRef.current?.(d.cart_authorized);
        lastAuth.current = d.cart_authorized;
        setAuthorized(d.cart_authorized);
      }
      if (known.current === null) {
        known.current = new Set(list.map((n) => n.id));
      } else {
        const fresh = list.filter((n) => !known.current.has(n.id));
        fresh.forEach((n) => known.current.add(n.id));
        if (fresh.length) onNewRef.current?.(fresh);
      }
    } catch {
      /* gagal sementara (offline): coba lagi pada putaran berikutnya */
    }
  }, [userId, enabled]);

  useEffect(() => {
    if (!userId || !enabled) return;
    setSeen(readSeen(userId));
    load();
    const timer = setInterval(load, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, enabled, load]);

  const unseen = items.filter((n) => !seen.has(n.id));
  const markAllSeen = useCallback(() => {
    if (!userId) return;
    setSeen((prev) => {
      const next = new Set(prev);
      items.forEach((n) => next.add(n.id));
      writeSeen(userId, next);
      return next;
    });
  }, [userId, items]);

  return {
    items,
    seen,
    authorized,
    unseenCount: unseen.length,
    markAllSeen,
    reload: load,
  };
}

const TONE = {
  green: "bg-emerald-soft text-emerald",
  red: "bg-red-soft text-red",
  amber: "bg-amber-soft text-amber-deep",
};

const waktu = (iso, now = new Date()) => {
  const d = new Date(iso);
  const f = (o) =>
    new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ...o });
  const hhmm = f({ hour: "2-digit", minute: "2-digit", hour12: false })
    .format(d)
    .replace(".", ":");
  const day = (x) =>
    f({ year: "numeric", month: "2-digit", day: "2-digit" }).format(x);
  if (day(d) === day(now)) return `Hari ini · ${hhmm} WIB`;
  if (day(d) === day(new Date(now.getTime() - 86_400_000)))
    return `Kemarin · ${hhmm} WIB`;
  return `${f({ day: "numeric", month: "short" }).format(d)} · ${hhmm} WIB`;
};

/** Tombol lonceng di header + lencana jumlah yang belum dibaca. */
export function NotificationBell({ count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        count ? `Pemberitahuan, ${count} belum dibaca` : "Pemberitahuan"
      }
      className="relative grid size-10 place-items-center rounded-xl border border-espresso-line bg-espresso-raised text-cream transition-colors hover:border-amber focus-visible:outline-2 focus-visible:outline-amber"
    >
      <Icon name="bell" size={18} className={count ? "text-amber" : ""} />
      {count > 0 && (
        <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-red px-1 text-[11px] font-extrabold leading-5 text-white ring-2 ring-espresso">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </button>
  );
}

/** Panel pemberitahuan: bottom-sheet di HP, dialog di tengah di layar lebar. */
export function NotificationSheet({ items, seen, onClose }) {
  return (
    <Sheet onClose={onClose} label="Pemberitahuan">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Pemberitahuan</h2>
      <p className="mt-1 text-xs text-muted">3 hari terakhir</p>
      {items.length === 0 ? (
        <div className="mt-4 rounded-2xl bg-white px-4 py-10 text-center shadow-card">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-sand text-muted">
            <Icon name="bell" size={22} />
          </span>
          <p className="mt-3 text-sm font-bold text-espresso">
            Belum ada pemberitahuan
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Kabar shift berakhir dan keputusan admin akan muncul di sini.
          </p>
        </div>
      ) : (
        <ul className="mt-3 max-h-[60dvh] space-y-2 overflow-y-auto pr-0.5">
          {items.map((n) => {
            const d = describeNotification(n);
            return (
              <li
                key={n.id}
                className="flex items-start gap-3 rounded-2xl bg-white p-3 shadow-card"
              >
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-xl ${TONE[d.tone]}`}
                >
                  <Icon name={d.icon} size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13.5px] font-bold leading-snug text-espresso">
                      {d.title}
                    </p>
                    {!seen.has(n.id) && (
                      <span
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-amber"
                        aria-label="Baru"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-snug text-muted">
                    {d.text}
                  </p>
                  <p className="mt-1 text-[11px] font-semibold text-muted/80">
                    {waktu(n.at)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        onClick={onClose}
        autoFocus
        className="bg-gradient-amber mt-4 h-12 w-full rounded-xl text-base font-bold text-white shadow-cta active:scale-[.98]"
      >
        Tutup
      </button>
    </Sheet>
  );
}
