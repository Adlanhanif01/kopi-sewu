// Cache GET sederhana: data terakhir langsung ditampilkan, lalu diperbarui dari server.
// Disimpan di memori (pindah halaman) dan sessionStorage (refresh). Dihapus saat login/logout.
const PREFIX = "ks_cache:";
const mem = new Map();

export function readCache(key) {
  if (!key) return null;
  if (mem.has(key)) return mem.get(key);
  try {
    return JSON.parse(sessionStorage.getItem(PREFIX + key));
  } catch {
    return null;
  }
}

export function writeCache(key, data) {
  if (!key) return;
  mem.set(key, data);
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(data));
  } catch {
    /* penyimpanan penuh: cukup di memori */
  }
}

export function clearCache() {
  mem.clear();
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* abaikan */
  }
}
