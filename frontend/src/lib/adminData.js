import { useEffect, useState } from "react";
import { api } from "./api.js";
import { readCache, writeCache } from "./cache.js";

/**
 * Dipakai PORTAL STAF (bukan halaman admin; halaman admin memakai useApi). Selama endpoint BELUM dibuat (404/501), pakai `placeholder` dan set
 * isPlaceholder=true supaya UI menampilkan lencana "Data contoh". Begitu tim backend membuat
 * endpoint-nya (data dari DB), halaman otomatis memakai data asli tanpa mengubah komponen.
 * Error lain (jaringan, 500, 401) tetap ditampilkan sebagai error, tidak disamarkan dengan data contoh.
 */
export function useResource(path, placeholder) {
  const [s, setS] = useState(() => {
    const data = readCache(path);
    return { data, error: "", loading: !data, isPlaceholder: false };
  });
  useEffect(() => {
    let alive = true;
    api(path)
      .then((data) => {
        if (!alive) return;
        writeCache(path, data);
        setS({ data, error: "", loading: false, isPlaceholder: false });
      })
      .catch((e) => {
        if (!alive) return;
        if (e.status === 404 || e.status === 501)
          setS({
            data: placeholder,
            error: "",
            loading: false,
            isPlaceholder: true,
          });
        else if (!readCache(path))
          setS({
            data: null,
            error: e.message,
            loading: false,
            isPlaceholder: false,
          });
      });
    return () => {
      alive = false;
    };
  }, [path, placeholder]);
  return s;
}
