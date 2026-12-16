import { useCallback, useEffect, useRef, useState } from "react";
import { jamWib, sendLocation } from "./staffData.js";

// Membagikan posisi GPS perangkat staf ke server selama shift aktif -> tampil live di peta customer.
//  - watchPosition: kirim saat bergeser >= MIN_MOVE_M, dan minimal tiap HEARTBEAT_MS walau diam
//    (tanpa heartbeat, gerobak yang parkir akan dianggap "tidak live" setelah 2 menit).
//  - Wake Lock menjaga layar tetap menyala (browser menghentikan GPS saat layar mati / tab di-background).
const MIN_MOVE_M = 15;
const MIN_GAP_MS = 3000;
const HEARTBEAT_MS = 20000;

function meters(a, b) {
  const R = 6371000;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * gps.state: idle | loading | ok | weak | denied | blocked | closed | error
 * enabled: true selama shift aktif. Mengembalikan { gps, refresh }.
 */
export function useLocationSharing({ enabled, onDenied, onShiftGone }) {
  const [gps, setGps] = useState({ state: "idle", time: "", accuracy: null });
  const [coordinates, setCoordinates] = useState(null);
  const last = useRef({ lat: null, lng: null, at: 0 });
  const latest = useRef(null);
  const inflight = useRef(false);
  const enabledRef = useRef(enabled);
  const cb = useRef({});
  enabledRef.current = enabled;
  cb.current = { onDenied, onShiftGone };

  const push = useCallback(async (pos, force = false) => {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    const now = Date.now();
    const l = last.current;
    if (!force) {
      if (now - l.at < MIN_GAP_MS) return;
      const moved = l.lat === null ? Infinity : meters(l, { lat, lng });
      if (moved < MIN_MOVE_M && now - l.at < HEARTBEAT_MS) return;
    }
    if (inflight.current) return;
    inflight.current = true;
    try {
      const r = await sendLocation({
        latitude: lat,
        longitude: lng,
        accuracy: Math.round(accuracy ?? 0),
      });
      if (r.accepted === false) return; // server membatasi kecepatan kiriman
      last.current = { lat, lng, at: now };
      setCoordinates({ latitude: lat, longitude: lng });
      setGps({
        state: "ok",
        time: jamWib(),
        at: now,
        accuracy: Math.round(accuracy ?? 0),
      });
    } catch (e) {
      if (e.code === "LOW_ACCURACY") {
        setCoordinates({ latitude: lat, longitude: lng });
        setGps({
          state: "weak",
          time: "",
          accuracy: Math.round(accuracy ?? 0),
        });
      } else if (e.code === "GPS_NOT_ALLOWED")
        setGps({ state: "blocked", time: "", accuracy: null });
      else if (e.code === "DAY_CLOSED") {
        setGps({ state: "closed", time: "", accuracy: null });
        cb.current.onShiftGone?.();
      } else if (e.code === "NO_ACTIVE_SHIFT") {
        setGps({ state: "idle", time: "", accuracy: null });
        cb.current.onShiftGone?.();
      } else setGps({ state: "error", time: "", accuracy: null });
    } finally {
      inflight.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      latest.current = null;
      setCoordinates(null);
      setGps((s) =>
        s.state === "denied" ? s : { state: "idle", time: "", accuracy: null },
      );
      return;
    }
    if (!("geolocation" in navigator)) {
      setGps({ state: "error", time: "", accuracy: null });
      return;
    }
    last.current = { lat: null, lng: null, at: 0 };
    setGps({ state: "loading", time: "", accuracy: null });

    const id = navigator.geolocation.watchPosition(
      (p) => {
        latest.current = p;
        push(p);
      },
      (err) => {
        if (err.code === 1) {
          setGps({ state: "denied", time: "", accuracy: null });
          cb.current.onDenied?.();
        } else if (err.code === 2)
          setGps({ state: "error", time: "", accuracy: null });
        // code 3 (timeout): biarkan watch mencoba lagi
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    const beat = setInterval(() => {
      if (latest.current && Date.now() - last.current.at >= HEARTBEAT_MS)
        push(latest.current, true);
    }, 10000);

    let lock = null;
    const takeLock = async () => {
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        /* tidak didukung / ditolak: abaikan */
      }
    };
    takeLock();
    const onVis = () => document.visibilityState === "visible" && takeLock();
    document.addEventListener("visibilitychange", onVis);

    return () => {
      navigator.geolocation.clearWatch(id);
      clearInterval(beat);
      document.removeEventListener("visibilitychange", onVis);
      lock?.release?.().catch(() => {});
    };
  }, [enabled, push]);

  /** Tombol "Update GPS": ambil posisi segar sekarang dan (bila shift aktif) kirim seketika. */
  const refresh = useCallback(() => {
    if (!("geolocation" in navigator))
      return setGps({ state: "error", time: "", accuracy: null });
    setGps((s) => ({ ...s, state: "loading" }));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        latest.current = p;
        setCoordinates({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
        });
        if (enabledRef.current) push(p, true);
        else
          setGps({
            state: "ok",
            time: jamWib(),
            accuracy: Math.round(p.coords.accuracy ?? 0),
          });
      },
      (err) => {
        if (err.code === 1) {
          setGps({ state: "denied", time: "", accuracy: null });
          cb.current.onDenied?.();
        } else setGps({ state: "error", time: "", accuracy: null });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }, [push]);

  return { gps, coordinates, refresh };
}
