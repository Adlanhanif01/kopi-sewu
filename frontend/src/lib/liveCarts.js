import { useEffect, useState } from "react";
import { api } from "./api.js";
import { EP } from "./endpoints.js";
import { cartLabel } from "./cartMapIcon.js";

// Peta customer real-time. Data awal lewat GET /carts/active, lalu diperbarui seketika lewat
// SSE (GET /carts/stream). Bila SSE putus/tidak didukung, otomatis jatuh ke polling tiap 15 detik.
const BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;
const POLL_MS = 15000;

/** Bentuk API -> bentuk yang dipakai komponen peta customer. */
export function toMapCart(c) {
  const aktif = c.status === "aktif";
  const isOutlet = c.unit_type === "outlet_tetap";
  const hasStaffGps = c.position_source === "gps";
  const hasLocation = isOutlet || hasStaffGps;
  const coords =
    hasLocation &&
    c.lat != null &&
    c.lng != null &&
    Number.isFinite(Number(c.lat)) &&
    Number.isFinite(Number(c.lng))
      ? [Number(c.lat), Number(c.lng)]
      : null;
  return {
    id: cartLabel(c.cart_id),
    cartId: c.cart_id,
    unitType: c.unit_type,
    name:
      aktif && hasLocation && c.area
        ? `${c.cart_name} • ${c.area}`
        : c.cart_name,
    area: aktif && hasLocation ? c.area : null,
    barista: c.alias, // alias, bukan nama asli staf
    status: aktif ? "aktif" : "tutup",
    coords,
    landmark: aktif && hasLocation ? c.location_name : null,
    openHours:
      aktif && c.open_since ? `Buka sejak ${c.open_since} WIB` : "Tutup",
    live: !!c.live,
    updatedAt: c.updated_at ? Date.parse(c.updated_at) : null,
    source: c.position_source,
  };
}

const mapAll = (d) => [...(d.carts ?? []), ...(d.closed ?? [])].map(toMapCart);

export function useLiveCarts() {
  const [state, setState] = useState({
    carts: [],
    loading: true,
    error: "",
    connected: false,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    let es = null;
    let poll = null;
    const apply = (d) =>
      alive &&
      setState((s) => ({ ...s, carts: mapAll(d), loading: false, error: "" }));
    const fetchOnce = () =>
      api(EP.cartsActive, { auth: false })
        .then(apply)
        .catch(
          (e) =>
            alive &&
            setState((s) => ({ ...s, loading: false, error: e.message })),
        );
    const startPoll = () => {
      if (!poll) poll = setInterval(fetchOnce, POLL_MS);
    };
    const stopPoll = () => {
      clearInterval(poll);
      poll = null;
    };

    fetchOnce();
    if (typeof EventSource === "undefined") startPoll();
    else {
      es = new EventSource(`${BASE}${EP.cartsStream}`);
      es.onopen = () => {
        stopPoll();
        alive && setState((s) => ({ ...s, connected: true }));
      };
      es.addEventListener("carts", (ev) => {
        stopPoll();
        try {
          apply(JSON.parse(ev.data));
          setState((s) => ({ ...s, connected: true }));
        } catch {
          /* frame rusak: tunggu frame berikutnya */
        }
      });
      es.onerror = () => {
        alive && setState((s) => ({ ...s, connected: false }));
        startPoll(); // EventSource mencoba tersambung ulang sendiri; polling menutup celahnya
      };
    }
    return () => {
      alive = false;
      es?.close();
      stopPoll();
    };
  }, [tick]);

  return { ...state, retry: () => setTick((t) => t + 1) };
}

/** "baru saja" / "12 dtk lalu" / "3 mnt lalu" */
export function agoLabel(ms, nowMs = Date.now()) {
  if (!ms) return "";
  const s = Math.max(0, Math.round((nowMs - ms) / 1000));
  if (s < 5) return "baru saja";
  if (s < 60) return `${s} dtk lalu`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} mnt lalu` : `${Math.round(m / 60)} jam lalu`;
}
