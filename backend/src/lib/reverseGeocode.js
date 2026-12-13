// Nama tempat dari koordinat GPS (reverse geocoding) untuk peta customer.
// - Ada GOOGLE_MAPS_API_KEY  -> Google Geocoding API.
// - Tidak ada                -> OpenStreetMap Nominatim (gratis, tanpa kunci; maks. ~1 permintaan/detik).
// Aman dipanggil sering: hasil di-cache per sel ±110 m, permintaan yang sama digabung, dan setiap
// kegagalan (jaringan putus, kuota habis, timeout) mengembalikan null, tidak pernah melempar error.
import { env } from "../config/env.js";

export const CACHE_MAX = 500;
export const HIT_TTL_MS = 24 * 60 * 60 * 1000; // nama jalan jarang berubah
export const MISS_TTL_MS = 60 * 1000; // gagal: coba lagi semenit kemudian, jangan menghujani layanan
export const TIMEOUT_MS = 1500;

const cache = new Map(); // kunci -> { value, until }
const inflight = new Map(); // kunci -> Promise

const keyOf = (lat, lng) => `${lat.toFixed(3)},${lng.toFixed(3)}`;
const clean = (s) => (typeof s === "string" ? s.trim() : "");

function fromGoogle(body) {
  if (body?.status !== "OK" || !body.results?.length) return null;
  const top = body.results[0];
  const comp = (...types) =>
    top.address_components?.find((c) => types.some((t) => c.types?.includes(t)))
      ?.long_name;
  const area =
    comp("administrative_area_level_2", "locality") ??
    comp("administrative_area_level_1");
  // "Jl. X No. 5, Sekupang, Batam, Kepulauan Riau 29425, Indonesia" -> "Jl. X No. 5, Sekupang"
  const name = clean(top.formatted_address)
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && !/^indonesia$/i.test(s) && !/\d{5}/.test(s))
    .slice(0, 2)
    .join(", ");
  return name ? { name, area: clean(area) || null } : null;
}

function fromNominatim(body) {
  if (!body || body.error) return null;
  const a = body.address ?? {};
  const place = clean(body.name) || clean(a.road);
  const sub = clean(
    a.suburb || a.village || a.neighbourhood || a.city_district,
  );
  const name = [place, sub].filter(Boolean).join(", ");
  const area = clean(a.city || a.town || a.county || a.state);
  return name ? { name, area: area || null } : null;
}

async function request(lat, lng, fetchImpl, signal) {
  if (env.googleMapsApiKey) {
    const u = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    u.search = new URLSearchParams({
      latlng: `${lat},${lng}`,
      language: "id",
      key: env.googleMapsApiKey,
    });
    const res = await fetchImpl(u, { signal });
    return res.ok ? fromGoogle(await res.json()) : null;
  }
  const u = new URL("https://nominatim.openstreetmap.org/reverse");
  u.search = new URLSearchParams({
    format: "jsonv2",
    lat: String(lat),
    lon: String(lng),
    zoom: "17",
    "accept-language": "id",
  });
  // Kebijakan Nominatim mewajibkan User-Agent yang mengenali aplikasinya.
  const res = await fetchImpl(u, {
    signal,
    headers: { "User-Agent": "KopiSewu/1.0 (peta gerobak)" },
  });
  return res.ok ? fromNominatim(await res.json()) : null;
}

/**
 * @returns {Promise<{name: string, area: string|null} | null>}
 * Menunggu paling lama TIMEOUT_MS. Bila lewat, permintaan tetap berjalan di latar belakang
 * dan mengisi cache untuk siaran berikutnya.
 */
export async function reverseGeocode(
  lat,
  lng,
  {
    fetchImpl = globalThis.fetch,
    nowMs = Date.now(),
    enabled = env.reverseGeocode,
  } = {},
) {
  if (!enabled || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const key = keyOf(lat, lng);
  const hit = cache.get(key);
  if (hit && hit.until > nowMs) return hit.value;

  let job = inflight.get(key);
  if (!job) {
    const ctl = new AbortController();
    const abort = setTimeout(() => ctl.abort(), 8000); // jaring pengaman, bukan batas tunggu
    abort.unref?.();
    job = request(lat, lng, fetchImpl, ctl.signal)
      .catch(() => null)
      .then((value) => {
        cache.delete(key); // taruh paling akhir -> urutan Map = urutan terbaru
        cache.set(key, {
          value,
          until: Date.now() + (value ? HIT_TTL_MS : MISS_TTL_MS),
        });
        if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
        return value;
      })
      .finally(() => {
        clearTimeout(abort);
        inflight.delete(key);
      });
    inflight.set(key, job);
  }
  let timer;
  const wait = new Promise((r) => {
    timer = setTimeout(() => r(null), TIMEOUT_MS);
    timer.unref?.();
  });
  try {
    return await Promise.race([job, wait]);
  } finally {
    clearTimeout(timer);
  }
}

// Hanya untuk pengujian
export const _reset = () => {
  cache.clear();
  inflight.clear();
};
