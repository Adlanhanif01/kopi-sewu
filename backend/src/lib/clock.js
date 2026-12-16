// Satu-satunya sumber "sekarang" untuk aturan staf. Di produksi selalu jam server yang asli.
// setClock HANYA untuk pengujian otomatis (mengatur jam palsu); di NODE_ENV=production ia menolak.
// Tidak ada route/input pengguna yang bisa memanggilnya.
let fn = () => new Date();
export const now = () => fn();
export const setClock = (f) => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("setClock hanya boleh dipakai saat pengujian");
  }
  fn = f ?? (() => new Date());
};
