/** Jarak garis lurus (km) antara dua titik [lat, lng]. */
export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 0.65 -> "650 m", 1.234 -> "1,2 km" */
export function jarakLabel(km) {
  if (km == null) return "";
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toFixed(1).replace(".", ",")} km`;
}
