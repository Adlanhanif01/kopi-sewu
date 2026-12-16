export const rupiah = (n) =>
  "Rp " + Math.round(Number(n)).toLocaleString("id-ID");
export const num = (n) => Number(n).toLocaleString("id-ID");
/** 134.000 -> "134rb", 1.250.000 -> "1,25jt" */
export const ringkas = (n) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0).replace(".", ",")}jt`
    : `${Math.round(n / 1000)}rb`;
/** 57.1 -> "57,1" */
export const persen = (n) => String(n).replace(".", ",");
/** CRT-01 -> "G01", outlet tetap CRT-00 -> "Outlet" */
export const cartLabel = (id) =>
  id === "CRT-00" ? "Outlet" : id.replace("CRT-", "G");
const BLN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
/** "2026-10-31" -> "31 Okt 2026" ; tanpa tahun: "31 Okt" */
export const tgl = (iso, tahun = true) =>
  iso
    ? `${Number(iso.slice(8, 10))} ${BLN[Number(iso.slice(5, 7)) - 1]}${tahun ? " " + iso.slice(0, 4) : ""}`
    : "—";
export const bulan = (m) => BLN[Number(m.slice(5, 7)) - 1];
/** perubahan persen vs periode sebelumnya, null bila tak ada pembanding */
export const delta = (cur, prev) => (prev ? ((cur - prev) / prev) * 100 : null);

const BLN_PANJANG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
/** "2026-10" -> "Oktober 2026" */
export const bulanPanjang = (ym) =>
  ym ? `${BLN_PANJANG[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}` : "—";
