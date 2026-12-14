import { useEffect, useMemo } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import { ringkas, rupiah } from "../../lib/format.js";
import { agoLabel } from "../../lib/liveCarts.js";
import { getAdminCartPosition } from "../../lib/adminMap.js";
import { cartLabel, createCartMapIcon } from "../../lib/cartMapIcon.js";

function Fit({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    const bounds = L.latLngBounds(points);
    const currentBounds = map.getBounds();
    if (!currentBounds.isValid() || !currentBounds.contains(bounds))
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  }, [map, points]);
  return null;
}

const GPS_FRESH_MS = 120_000; // sama dengan peta pelanggan: lewat 2 menit tanda "live" padam
const WIB_MS = (iso) => (iso ? Date.parse(`${iso}+07:00`) : null);

function Legend({ hasGps }) {
  return (
    <ul className="mt-2 grid gap-1.5 text-xs text-muted sm:grid-cols-2">
      <li className="flex items-start gap-2">
        <span className="mt-0.5 size-3.5 shrink-0 rounded-[5px] border-2 border-white bg-espresso shadow" aria-hidden="true" />
        <span>
          <b className="text-espresso">Kotak OUT</b> = outlet tetap, selalu
          ditampilkan meski sedang tutup.
        </span>
      </li>
      {hasGps && (
        <li className="flex items-start gap-2">
          <span
            className="mt-0.5 size-3.5 shrink-0 rounded-[5px] border-2 border-white bg-espresso shadow"
            aria-hidden="true"
          />
          <span>
            <b className="text-espresso">Kotak gerobak</b> = posisi yang
            dikirim staf melalui GPS. Titik berubah abu-abu jika sudah lebih
            dari 2 menit.
          </span>
        </li>
      )}
    </ul>
  );
}

/**
 * Peta Leaflet titik operasional. Pin bernomor = lokasi (peringkat & ukuran mengikuti omzet periode).
 * Lingkaran hijau = gerobak yang sedang aktif (posisi GPS live bila ada, selain itu titik lokasinya).
 */
export default function AdminMap({ locations, carts = [] }) {
  const cartPositions = useMemo(
    () =>
      carts.flatMap((cart) => {
        const position = getAdminCartPosition(cart, locations);
        return position ? [{ cart, position }] : [];
      }),
    [carts, locations],
  );
  const gpsCarts = cartPositions.filter(
    ({ cart }) =>
      cart.unit_type !== "outlet_tetap" &&
      cart.current_latitude != null &&
      cart.current_longitude != null,
  );
  const fitPoints = useMemo(
    () => cartPositions.map(({ position }) => position),
    [cartPositions],
  );
  return (
    <>
      <div className="h-72 overflow-hidden rounded-2xl ring-1 ring-line sm:h-80">
        <MapContainer
          center={[1.118, 104.005]}
          zoom={12}
          scrollWheelZoom={false}
          className="size-full"
          aria-label="Peta lokasi jualan Kopi Sewu"
        >
          <TileLayer
            attribution="&copy; OpenStreetMap"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Fit points={fitPoints} />
          {cartPositions.map(({ cart: c, position: pos }) => {
            const hasGps = c.unit_type !== "outlet_tetap";
            const at = WIB_MS(c.last_updated_at);
            const fresh =
              hasGps && at != null && Date.now() - at < GPS_FRESH_MS;
            const location = locations.find(
              (item) => item.location_id === c.home_location_id,
            );
            return (
              <Marker
                key={c.cart_id}
                position={pos}
                icon={createCartMapIcon(
                  cartLabel(c.cart_id),
                  hasGps ? fresh : c.status === "aktif",
                )}
                title={c.cart_name}
                alt={`Lokasi ${c.cart_name}`}
              >
                <Tooltip direction="right">{c.cart_name}</Tooltip>
                <Popup>
                  <b>{c.cart_name}</b>
                  <br />
                  {hasGps
                    ? `GPS ${fresh ? "live" : agoLabel(at) || "terakhir diketahui"}`
                    : location?.location_name ?? c.home_location_name}
                  {location && (
                    <>
                      <br />
                      Pemasukan outlet: {rupiah(location.total_revenue_idr)}
                      <br />
                      Sekitar {ringkas(location.revenue_per_hour_idr)} per jam buka
                    </>
                  )}
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
      <Legend hasGps={gpsCarts.length > 0} />
    </>
  );
}
