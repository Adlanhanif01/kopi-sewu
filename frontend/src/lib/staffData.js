import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api.js";
import { readCache, writeCache } from "./cache.js";
import { EP } from "./endpoints.js";

/* ------------------------------------------------------------------------------------------
 * DATA & KONTRAK UNTUK PORTAL STAF
 * Utk mas adlan
 * Selama endpoint menu belum ada (404/501) layar memakai data contoh di bawah
 * dan menampilkan lencana "Data contoh". Begitu endpoint dibuat, layar
 * otomatis memakai data asli (lihat useResource di adminData.js).
 *
 * GET  /api/v1/menu
 *   -> { menu: [{ menu_id, menu_name, category: 'Kopi'|'Non Kopi'|'Botolan', unit_type: 'cup'|'botol',
 *        price, image_url|null, is_available }] }            (tabel menu)
 * GET  /api/v1/locations -> data lokasi untuk referensi internal GPS (tidak ditampilkan sebagai opsi staf)
 * POST /api/v1/transactions
 *   body { mode: 'satuan'|'batch', payment_method: 'Tunai'|'QRIS',
 *          items: [{ menu_id, qty }] }
 *   -> { transaction_id, total_qty, total_price }
 *   Harga, kategori, unit_type, total, HPP WAJIB dihitung backend (jangan percaya angka dari frontend).
 *   qty tiap item 1–100; qty >= 15 otomatis 'bulk_order'. payment_method wajib (tidak boleh kosong).
 *
 * ENDPOINT LIVE (riwayat harian + shift) — penjelasan lengkap: docs/FITUR_STAF_RIWAYAT_HARIAN.md
 * GET   /shifts/current            -> { server_time, wib, closing, cart, shift|null }
 * POST  /shifts/start              { cup_dibawa, botol_dibawa?, mode_operasi?, weather? }
 * POST  /shifts/end                { setoran_tunai_fisik?, mutasi_qris_aktual? }  (sisa stok dihitung server)
 * GET   /transactions?date=        -> { date, is_today, closing, summary, shifts[], rows[] }
 * PATCH /transactions/:id          { menu_id?, qty?, payment_method? }   403 TX_LOCKED bila terkunci
 * DELETE /transactions/:id                                               403 TX_LOCKED bila terkunci
 * ---------------------------------------------------------------------------------------- */

const driveThumb = (id) =>
  `https://drive.google.com/thumbnail?id=${id}&sz=w480`;

export const MENU_PLACEHOLDER = {
  menu: [
    {
      menu_id: "MNU-01",
      menu_name: "Butterscotch",
      category: "Kopi",
      unit_type: "cup",
      price: 18000,
      image_url: driveThumb("1Qk8ANUc1KEQpKWmaXTIyD57Xn5qutoLG"),
      is_available: true,
    },
    {
      menu_id: "MNU-02",
      menu_name: "Kopi Susu",
      category: "Kopi",
      unit_type: "cup",
      price: 15000,
      image_url: driveThumb("1vFED9hUBr_SJOSLa5rRdHzT5Ey785H5l"),
      is_available: true,
    },
    {
      menu_id: "MNU-03",
      menu_name: "Americano",
      category: "Kopi",
      unit_type: "cup",
      price: 15000,
      image_url: driveThumb("1nI84_NxWEbcGHOzmDzW17WDKTN56khdw"),
      is_available: true,
    },
    {
      menu_id: "MNU-04",
      menu_name: "Sunkisst Americano",
      category: "Kopi",
      unit_type: "cup",
      price: 18000,
      image_url: driveThumb("1dTfRQQ6c6C5oXHNbI-OgbvYLXR62h2e6"),
      is_available: true,
    },
    {
      menu_id: "MNU-05",
      menu_name: "Lemon Coffee",
      category: "Kopi",
      unit_type: "cup",
      price: 18000,
      image_url: driveThumb("1cnFUUmv2iiwkGO55Ek-x12QjJS8xQL_o"),
      is_available: true,
    },
    {
      menu_id: "MNU-06",
      menu_name: "Caramel Macchiato",
      category: "Kopi",
      unit_type: "cup",
      price: 18000,
      image_url: driveThumb("10Tp9HCD80FmJuBdsJaK97MEt6leYXrEj"),
      is_available: true,
    },
    {
      menu_id: "MNU-07",
      menu_name: "Kopi Aren",
      category: "Kopi",
      unit_type: "cup",
      price: 18000,
      image_url: driveThumb("1QqJVMsbQe6IoCfFP-iBm8djNIeGfe9aU"),
      is_available: true,
    },
    {
      menu_id: "MNU-08",
      menu_name: "Kopi Sewu Signature",
      category: "Kopi",
      unit_type: "cup",
      price: 18000,
      image_url: driveThumb("1uJmUZzlsfDoo63rV9vErfAD1ngNxhCkw"),
      is_available: true,
    },
    {
      menu_id: "MNU-09",
      menu_name: "Strawberry Matcha Latte",
      category: "Non Kopi",
      unit_type: "cup",
      price: 20000,
      image_url: driveThumb("1jNqx7cgelMOpS_wwhU-UdlZwTEtVFpy5"),
      is_available: true,
    },
    {
      menu_id: "MNU-10",
      menu_name: "Classic Dark Choco",
      category: "Non Kopi",
      unit_type: "cup",
      price: 16000,
      image_url: driveThumb("1VJBoWFSYbK6zqgtNnx9mfFjHORK36SwZ"),
      is_available: true,
    },
    {
      menu_id: "MNU-11",
      menu_name: "Chocoberry",
      category: "Non Kopi",
      unit_type: "cup",
      price: 20000,
      image_url: driveThumb("1_r5AjF68OSNAUHQDYaoDgnk05CRUl9-Y"),
      is_available: true,
    },
    {
      menu_id: "MNU-12",
      menu_name: "Matcha Latte",
      category: "Non Kopi",
      unit_type: "cup",
      price: 16000,
      image_url: driveThumb("1VxvOdW-xEo1fqoShmjMEn7YUMt7KoQsy"),
      is_available: true,
    },
    {
      menu_id: "MNU-13",
      menu_name: "Botolan 1 Liter",
      category: "Botolan",
      unit_type: "botol",
      price: 75000,
      image_url: null,
      is_available: true,
    },
    {
      menu_id: "MNU-14",
      menu_name: "Botolan 250 ml",
      category: "Botolan",
      unit_type: "botol",
      price: 25000,
      image_url: null,
      is_available: true,
    },
  ],
};

export const CATEGORIES = ["Semua", "Kopi", "Non Kopi", "Botolan"];

/** Terima bentuk { menu: [...] } maupun array langsung. */
export const toList = (data, key) =>
  Array.isArray(data) ? data : Array.isArray(data?.[key]) ? data[key] : [];

/** Kirim transaksi ke server. Gagal = error nyata (tidak ada lagi "pura-pura tersimpan"). */
export async function submitTransaction(payload) {
  const res = await api("/transactions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return { ...res, demo: false };
}

const pad = (n, l = 2) => String(n).padStart(l, "0");

/** "#KS-201126-048" (ddmmyy + nomor urut). Hanya untuk tampilan saat backend belum memberi ID. */
export function localTxId(seq, d = new Date()) {
  return `#KS-${pad(d.getDate())}${pad(d.getMonth() + 1)}${String(d.getFullYear()).slice(2)}-${pad(seq, 3)}`;
}

const WIB = { timeZone: "Asia/Jakarta" };
export const jamWib = (d = new Date()) =>
  `${new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...WIB,
  })
    .format(d)
    .replace(".", ":")} WIB`;
export const tanggalPanjang = (d = new Date()) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...WIB,
  }).format(d);

/* ------------------------------------------------------------------------------------------
 * SHIFT & RIWAYAT TRANSAKSI HARIAN (endpoint nyata, tanpa data contoh)
 * Penguncian ditentukan SERVER; `editable` / `lock_message` dari server hanya ditampilkan di UI.
 * ---------------------------------------------------------------------------------------- */
const body = (o) => JSON.stringify(o);
export const getCurrentShift = () =>
  api(EP.shiftCurrent).then((d) => ({
    ...d,
    // selisih jam server vs jam HP, agar hitung mundur closing tidak tergantung jam HP yang salah
    _offset: Date.parse(d.server_time) - Date.now(),
  }));
export const getStaffLocations = () => api(EP.locationList);
export const startShift = (o) =>
  api(EP.shiftStart, { method: "POST", body: body(o) });
export const endShift = (o) =>
  api(EP.shiftEnd, { method: "POST", body: body(o) });
export const sendLocation = (o) =>
  api(EP.shiftLocation, { method: "POST", body: body(o) });
export const getDayTransactions = (date) => api(EP.txByDate(date));
export const requestVoid = (id, reason) =>
  api(`/transactions/${encodeURIComponent(id)}/void`, {
    method: "POST",
    body: { reason },
  });

export const getNotifications = () => api("/transactions/notifications");
export const requestEdit = (id, payload) =>
  api(`/transactions/${encodeURIComponent(id)}/edit`, {
    method: "POST",
    body: payload,
  });

/** Ambil data + reload manual. Data lama tetap tampil saat memuat ulang (tanpa berkedip). */
export function useRemote(fetcher, deps, { skip = false, key } = {}) {
  const [s, setS] = useState(() => ({
    data: skip ? null : readCache(key),
    error: "",
    loading: !skip,
  }));
  const [n, setN] = useState(0);
  useEffect(() => {
    if (skip) {
      setS({ data: null, error: "", loading: false });
      return;
    }
    let alive = true;
    const cached = readCache(key);
    setS((p) => ({ ...p, data: cached ?? p.data, loading: true, error: "" }));
    fetcher()
      .then((data) => {
        if (!alive) return;
        writeCache(key, data);
        setS({ data, error: "", loading: false });
      })
      .catch(
        (e) =>
          alive &&
          setS((p) => ({
            ...p,
            error: e.message,
            loading: false,
            status: e.status,
          })),
      );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n, skip]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { ...s, reload };
}

const wibFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const wibMinutes = (ms) => {
  const p = Object.fromEntries(
    wibFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
  );
  return Number(p.hour) * 60 + Number(p.minute);
};

/** Hitung mundur jam closing (berdasar jam server). null selama data belum ada. */
export function useClosingClock(snapshot) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 20000);
    return () => clearInterval(t);
  }, []);
  return useMemo(() => {
    if (!snapshot?.closing) return null;
    const [h, m] = snapshot.closing.closing_time.split(":").map(Number);
    const limit = h * 60 + m;
    const nowMin = wibMinutes(Date.now() + (snapshot._offset ?? 0));
    const closed = nowMin >= limit;
    return {
      closingTime: snapshot.closing.closing_time,
      closed,
      minutesLeft: closed ? 0 : limit - nowMin,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, tick]);
}

const D = { timeZone: "UTC" };
/** "2026-12-06" -> "Minggu, 6 Desember 2026" (tanpa geser zona waktu) */
export const tanggalLabel = (date) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...D,
  }).format(new Date(`${date}T12:00:00Z`));
export const geserTanggal = (date, n) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
