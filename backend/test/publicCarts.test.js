import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPublicCarts,
  fetchPublicCarts,
  GPS_FRESH_MS,
} from "../src/lib/publicCarts.js";
import { reverseGeocode, _reset } from "../src/lib/reverseGeocode.js";

const base = {
  cart_id: "CRT-01",
  cart_name: "Gerobak 01",
  unit_type: "gerobak_keliling",
  staff_alias: "Rider A",
  is_authorized: true,
  is_active: true,
  current_latitude: null,
  current_longitude: null,
  last_updated_at: null,
  home_name: "Rumah",
  home_area: "A",
  home_lat: "1.100000",
  home_lng: "104.000000",
  cur_name: "Spot",
  cur_area: "B",
  cur_lat: "1.200000",
  cur_lng: "104.100000",
  shift_start: "2026-12-06 08:01:00",
};
const T0 = Date.parse("2026-12-06T02:00:00Z");

test("GPS segar -> live; DECIMAL (string dari pg) dikonversi ke angka", () => {
  const r = buildPublicCarts(
    [
      {
        ...base,
        current_latitude: "1.200500",
        current_longitude: "104.100200",
        last_updated_at: new Date(T0 - 30_000),
      },
    ],
    { nowMs: T0 },
  );
  const c = r.carts[0];
  assert.deepEqual(
    [c.lat, c.lng, c.position_source, c.live, c.status, c.open_since],
    [1.2005, 104.1002, "gps", true, "aktif", "08:01"],
  );
  // GPS di sekitar titik pilihan staf -> nama titik itu dipakai
  assert.deepEqual(
    [c.location_name, c.area, c.name_source],
    ["Spot", "B", "lokasi"],
  );
});

test("GPS basi -> live=false tetapi posisi terakhir tetap; batas tepat 120 detik masih live", () => {
  const row = (age) => ({
    ...base,
    current_latitude: "1.13",
    current_longitude: "104.05",
    last_updated_at: new Date(T0 - age),
  });
  assert.equal(
    buildPublicCarts([row(GPS_FRESH_MS)], { nowMs: T0 }).carts[0].live,
    true,
  );
  const stale = buildPublicCarts([row(GPS_FRESH_MS + 1)], { nowMs: T0 })
    .carts[0];
  assert.deepEqual([stale.live, stale.lat], [false, 1.13]);
});

test("tanpa GPS -> titik lokasi pilihan staf; tanpa lokasi -> titik asal", () => {
  assert.equal(
    buildPublicCarts([base], { nowMs: T0 }).carts[0].position_source,
    "lokasi",
  );
  const r = buildPublicCarts(
    [{ ...base, cur_lat: null, cur_lng: null, cur_name: null }],
    { nowMs: T0 },
  );
  assert.equal(r.carts[0].position_source, "home");
});

test("outlet selalu memakai lokasi tetap saat aktif maupun tutup", () => {
  const outlet = {
    ...base,
    cart_id: "CRT-00",
    cart_name: "Outlet",
    unit_type: "outlet_tetap",
    home_name: "Outlet Tiban",
    home_area: "Tiban",
    home_lat: "1.1",
    home_lng: "104.0",
    current_latitude: "-6.9",
    current_longitude: "107.6",
    last_updated_at: new Date(T0),
  };
  const active = buildPublicCarts([outlet], { nowMs: T0 }).carts[0];
  const closed = buildPublicCarts(
    [{ ...outlet, shift_start: null }],
    { nowMs: T0 },
  ).closed[0];

  assert.deepEqual(
    [active.lat, active.lng, active.position_source, active.location_name],
    [1.1, 104, "home", "Outlet Tiban"],
  );
  assert.deepEqual(
    [closed.lat, closed.lng, closed.position_source, closed.location_name],
    [1.1, 104, "home", "Outlet Tiban"],
  );
});

test("shift aktif tetap memakai GPS walau flag is_active tertinggal false", () => {
  const cart = buildPublicCarts(
    [
      {
        ...base,
        is_active: false,
        current_latitude: "1.13",
        current_longitude: "104.05",
        last_updated_at: new Date(T0),
      },
    ],
    { nowMs: T0 },
  ).carts[0];
  assert.deepEqual(
    [cart.status, cart.position_source, cart.lat, cart.lng],
    ["aktif", "gps", 1.13, 104.05],
  );
});

test("tutup, belum diizinkan admin, dan lewat jam closing", () => {
  const r = buildPublicCarts(
    [
      {
        ...base,
        is_active: false,
        shift_start: null,
        current_latitude: "9",
        current_longitude: "9",
      },
      { ...base, cart_id: "CRT-02", is_authorized: false },
    ],
    { nowMs: T0 },
  );
  assert.equal(r.carts.length, 0);
  assert.equal(r.closed.length, 1); // yang tidak diizinkan tidak tampil sama sekali
  assert.deepEqual(
    [r.closed[0].lat, r.closed[0].position_source, r.closed[0].open_since],
    [1.1, "home", null],
  ); // GPS lama TIDAK bocor
  const late = buildPublicCarts([base], { dayClosed: true, nowMs: T0 });
  assert.deepEqual(
    [late.carts.length, late.closed[0].status, late.day_closed],
    [0, "tutup", true],
  );
});

test("keluaran publik tidak memuat data internal", () => {
  const c = buildPublicCarts([base], { nowMs: T0 }).carts[0];
  for (const k of [
    "staff_user_id",
    "full_name",
    "username",
    "user_id",
    "password_hash",
    "is_authorized",
  ])
    assert.ok(!(k in c), k);
});

const farGps = {
  ...base,
  current_latitude: "-6.917464", // Bandung, sedangkan titik pilihan staf di Batam
  current_longitude: "107.619123",
  last_updated_at: new Date(T0),
};

test("GPS jauh dari titik pilihan staf -> nama Batam TIDAK ditempel ke posisi Bandung", () => {
  const c = buildPublicCarts([farGps], { nowMs: T0 }).carts[0];
  assert.deepEqual([c.lat, c.lng], [-6.917464, 107.619123]);
  assert.notEqual(c.location_name, "Spot");
  assert.notEqual(c.area, "B");
  assert.equal(c.name_source, "gps");
  assert.equal(c.location_name, "Posisi live gerobak (GPS)");
});

test("GPS jauh + nama dari geocoding -> memakai nama hasil geocoding", () => {
  const c = buildPublicCarts(
    [{ ...farGps, gps_name: "Jl. Asia Afrika, Braga", gps_area: "Bandung" }],
    { nowMs: T0 },
  ).carts[0];
  assert.deepEqual(
    [c.location_name, c.area, c.name_source],
    ["Jl. Asia Afrika, Braga", "Bandung", "geocode"],
  );
});

test("tanpa titik pilihan staf, GPS dibandingkan dengan titik asal", () => {
  const noCur = { ...base, cur_name: null, cur_lat: null, cur_lng: null };
  const near = buildPublicCarts(
    [
      {
        ...noCur,
        current_latitude: "1.1004",
        current_longitude: "104.0003",
        last_updated_at: new Date(T0),
      },
    ],
    { nowMs: T0 },
  ).carts[0];
  assert.deepEqual([near.location_name, near.name_source], ["Rumah", "lokasi"]);
  const far = buildPublicCarts(
    [{ ...farGps, cur_name: null, cur_lat: null, cur_lng: null }],
    { nowMs: T0 },
  ).carts[0];
  assert.equal(far.name_source, "gps");
});

test("fetchPublicCarts memanggil geocoder hanya untuk gerobak buka yang GPS-nya jauh", async () => {
  const calls = [];
  const q = async () => ({
    rows: [
      farGps,
      { ...base, cart_id: "CRT-02" }, // tanpa GPS
      { ...farGps, cart_id: "CRT-03", shift_start: null }, // tutup
    ],
  });
  const r = await fetchPublicCarts(q, {
    nowMs: T0,
    geocode: async (lat, lng) => {
      calls.push([lat, lng]);
      return { name: "Braga", area: "Bandung" };
    },
  });
  assert.deepEqual(calls, [[-6.917464, 107.619123]]);
  assert.equal(
    r.carts.find((c) => c.cart_id === "CRT-01").location_name,
    "Braga",
  );
  assert.equal(r.closed[0].location_name, "Rumah"); // gerobak tutup tetap di titik asalnya
});

test("reverseGeocode: parse Nominatim, cache per sel, dan gagal -> null tanpa error", async () => {
  _reset();
  let hits = 0;
  const ok = async () => {
    hits++;
    return {
      ok: true,
      json: async () => ({
        name: "",
        address: { road: "Jalan Braga", suburb: "Braga", city: "Bandung" },
      }),
    };
  };
  const o = { fetchImpl: ok, enabled: true };
  assert.deepEqual(await reverseGeocode(-6.9174, 107.6191, o), {
    name: "Jalan Braga, Braga",
    area: "Bandung",
  });
  await reverseGeocode(-6.91741, 107.61912, o); // titik hampir sama -> dari cache
  assert.equal(hits, 1);

  _reset();
  const boom = async () => {
    throw new Error("offline");
  };
  assert.equal(
    await reverseGeocode(1, 104, { fetchImpl: boom, enabled: true }),
    null,
  );
  assert.equal(
    await reverseGeocode(1, 104, { fetchImpl: ok, enabled: false }),
    null,
  );
  assert.equal(
    await reverseGeocode(NaN, 104, { fetchImpl: ok, enabled: true }),
    null,
  );
});
