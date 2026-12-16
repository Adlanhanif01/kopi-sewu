import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import { readCache, writeCache } from "./cache.js";

/** Ambil data GET. path=null -> tidak memanggil. Data lama tetap tampil saat memuat ulang (loading=true). */
export function useApi(path) {
  const [state, setState] = useState(() => {
    const data = readCache(path);
    return {
      data,
      path: data ? path : undefined,
      error: "",
      loading: Boolean(path),
    };
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    const cached = readCache(path);
    setState((s) =>
      cached && s.path !== path
        ? { data: cached, path, error: "", loading: true }
        : { ...s, loading: true, error: "" },
    );
    api(path)
      .then((data) => {
        if (!alive) return;
        writeCache(path, data);
        setState({ data, path, error: "", loading: false });
      })
      .catch(
        (e) =>
          alive &&
          // Gagal memuat ulang path yang sama: data lama dipertahankan agar layar & form tidak hilang.
          setState((s) => ({
            data: s.path === path ? s.data : null,
            path: s.path,
            error: e.message,
            loading: false,
          })),
      );
    return () => {
      alive = false;
    };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

/** Muat ulang berkala (hanya saat tab terlihat). Dipakai untuk data live seperti posisi gerobak. */
export function useAutoReload(reload, ms = 20000) {
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, ms);
    return () => clearInterval(id);
  }, [reload, ms]);
}
