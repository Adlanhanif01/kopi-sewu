// Data peta publik (customer). MURNI + satu fungsi query.
// Hanya info yang aman untuk publik: alias (bukan nama asli staf), posisi gerobak, status.
import { reverseGeocode } from "./reverseGeocode.js";

export const GPS_FRESH_MS = 120_000; // lewat ini tanda "live" padam (HP mati/sinyal hilang)
// GPS lebih jauh dari ini dari titik lokasi pilihan staf -> nama titik itu tidak lagi menggambarkan posisinya.
export const NAME_MATCH_KM = 1;

const num = (v) =>
  v === null || v === undefined || v === "" ? null : Number(v);
const toMs = (v) => {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.getTime();
  const s = String(v);
  const ms = Date.parse(
    /[zZ]|[+-]\d\d(:?\d\d)?$/.test(s)
      ? s.replace(" ", "T")
      : `${s.replace(" ", "T")}Z`,
  );
  return Number.isNaN(ms) ? null : ms;
};

function distKm(aLat, aLng, bLat, bLng) {
  const rad = (d) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(bLat - aLat) / 2) ** 2 +
    Math.cos(rad(aLat)) *
      Math.cos(rad(bLat)) *
      Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Titik yang namanya dipakai untuk gerobak ini: lokasi pilihan staf, kalau tidak ada titik asal. */
function namedPoint(r) {
  return r.cur_name != null
    ? [num(r.cur_lat), num(r.cur_lng)]
    : [num(r.home_lat), num(r.home_lng)];
}

/** GPS ada, tetapi jauh dari titik yang namanya akan dipakai (atau titik itu tak punya koordinat). */
function gpsFarFromName(r) {
  const gLat = num(r.current_latitude);
  const gLng = num(r.current_longitude);
  if (gLat === null || gLng === null) return false;
  const [pLat, pLng] = namedPoint(r);
  if (pLat === null || pLng === null) return true;
  return distKm(gLat, gLng, pLat, pLng) > NAME_MATCH_KM;
}

/**
 * rows: hasil query fetchPublicCarts. dayClosed: sudah lewat jam closing -> semua dianggap tutup.
 * Gerobak aktif memakai GPS bila ada, jika tidak memakai titik lokasi yang dipilih staf.
 * Gerobak tutup ditampilkan di titik asalnya.
 */
export function buildPublicCarts(
  rows,
  { dayClosed = false, nowMs = Date.now() } = {},
) {
  const carts = [];
  const closed = [];
  for (const r of rows) {
    if (!r.is_authorized) continue;
    const hasGps =
      num(r.current_latitude) !== null && num(r.current_longitude) !== null;
    const open = !!r.shift_start && !dayClosed;
    let lat,
      lng,
      source,
      name,
      area,
      updated = null,
      nameSource = "lokasi",
      live = false;
    const gLat = num(r.current_latitude);
    const gLng = num(r.current_longitude);
    if (r.unit_type === "outlet_tetap") {
      [lat, lng, source] = [num(r.home_lat), num(r.home_lng), "home"];
      name = r.home_name;
      area = r.home_area;
    } else if (open && gLat !== null && gLng !== null) {
      [lat, lng, source] = [gLat, gLng, "gps"];
      updated = toMs(r.last_updated_at);
      live = updated !== null && nowMs - updated <= GPS_FRESH_MS;
      if (gpsFarFromName(r)) {
        // Posisi GPS bukan di titik pilihan staf: jangan menempelkan nama tempat lain (mis. GPS di
        // Bandung tapi bernama "Batam Centre"). Pakai nama hasil reverse geocoding bila ada.
        name = r.gps_name ?? "Posisi live gerobak (GPS)";
        area = r.gps_area ?? "Lokasi live";
        nameSource = r.gps_name ? "geocode" : "gps";
      } else {
        name = r.cur_name ?? r.home_name;
        area = r.cur_area ?? r.home_area;
      }
    } else if (open && num(r.cur_lat) !== null) {
      [lat, lng, source] = [num(r.cur_lat), num(r.cur_lng), "lokasi"];
      name = r.cur_name;
      area = r.cur_area;
    } else {
      [lat, lng, source] = [num(r.home_lat), num(r.home_lng), "home"];
      name = r.home_name;
      area = r.home_area;
    }
    const item = {
      cart_id: r.cart_id,
      cart_name: r.cart_name,
      unit_type: r.unit_type,
      alias: r.staff_alias,
      status: open ? "aktif" : "tutup",
      lat,
      lng,
      position_source: source,
      live,
      updated_at: updated === null ? null : new Date(updated).toISOString(),
      location_name: name,
      area,
      name_source: nameSource, // lokasi = titik pilihan staf | geocode = dari koordinat GPS | gps = hanya koordinat
      open_since:
        open && r.shift_start ? String(r.shift_start).slice(11, 16) : null,
    };
    (open ? carts : closed).push(item);
  }
  return { day_closed: dayClosed, carts, closed };
}

export async function fetchPublicCarts(q, opts) {
  const { rows } = await q(
    `SELECT c.cart_id, c.cart_name, c.unit_type, c.staff_alias, c.is_authorized, c.is_active,
            c.current_latitude, c.current_longitude, c.last_updated_at,
            hl.location_name AS home_name, hl.area AS home_area,
            hl.latitude AS home_lat, hl.longitude AS home_lng,
            cl.location_name AS cur_name, cl.area AS cur_area,
            cl.latitude AS cur_lat, cl.longitude AS cur_lng,
            active_shift.shift_start
       FROM carts c
       LEFT JOIN locations hl ON hl.location_id = c.home_location_id
       LEFT JOIN locations cl ON cl.location_id = c.current_location_id
       LEFT JOIN (
         SELECT cart_id, MAX(start_time)::text AS shift_start
           FROM shifts
          WHERE status = 'aktif' AND ($1::date IS NULL OR shift_date = $1::date)
          GROUP BY cart_id
       ) active_shift ON active_shift.cart_id = c.cart_id
      WHERE c.is_authorized = TRUE
      ORDER BY c.cart_id`,
    [opts?.today ?? null],
  );
  // Nama tempat untuk gerobak yang GPS-nya jauh dari titik pilihan staf (hanya yang perlu).
  const geocode = opts?.geocode ?? reverseGeocode;
  const named = await Promise.all(
    rows.map(async (r) => {
      if (
        !r.is_authorized ||
        r.unit_type === "outlet_tetap" ||
        !r.shift_start ||
        opts?.dayClosed
      )
        return r;
      if (!gpsFarFromName(r)) return r;
      const g = await geocode(
        num(r.current_latitude),
        num(r.current_longitude),
      );
      return g ? { ...r, gps_name: g.name, gps_area: g.area } : r;
    }),
  );
  return buildPublicCarts(named, opts);
}
