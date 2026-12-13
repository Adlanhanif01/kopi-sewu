import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";

/** Ambil data GET. path=null -> tidak memanggil. Data lama tetap tampil saat memuat ulang (loading=true). */
export function useApi(path) {
  const [state, setState] = useState({
    data: null,
    error: "",
    loading: Boolean(path),
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    api(path)
      .then(
        (data) => alive && setState({ data, path, error: "", loading: false }),
      )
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
