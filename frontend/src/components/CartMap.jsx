// Peta skematis (bukan tile map)  posisi titik dihitung dari lat/lon master lokasi.
// Peta Leaflet interaktif untuk pelanggan dibuat terpisah (/carts/active).
// Props: locations = [{ location_id, latitude, longitude }]; activeIds (opsional) = id lokasi yang sedang aktif.
export default function CartMap({ locations, activeIds }) {
  const lats = locations.map((l) => l.latitude);
  const lons = locations.map((l) => l.longitude);
  const [minLa, maxLa, minLo, maxLo] = [
    Math.min(...lats),
    Math.max(...lats),
    Math.min(...lons),
    Math.max(...lons),
  ];
  const pos = (l) => ({
    left: `${10 + ((l.longitude - minLo) / (maxLo - minLo || 1)) * 78}%`,
    top: `${14 + (1 - (l.latitude - minLa) / (maxLa - minLa || 1)) * 62}%`,
  });
  return (
    <div
      className="relative h-56 overflow-hidden rounded-2xl bg-[#F1EDE0] ring-1 ring-line sm:h-64"
      role="img"
      aria-label="Peta skematis titik operasional di Batam"
      style={{
        backgroundImage:
          "radial-gradient(rgba(62,39,35,.07) 1px, transparent 1.2px)",
        backgroundSize: "16px 16px",
      }}
    >
      <div className="absolute inset-x-0 bottom-0 h-12 bg-[#DDEAE8]" />
      <svg
        className="absolute inset-0 size-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          d="M6 58c10-14 26-20 40-24 14-4 24-12 38-8 10 3 14 14 10 24-4 9-14 12-24 16-14 5-30 12-44 6C14 69 2 66 6 58z"
          fill="#fff"
          opacity=".55"
          stroke="#E4D9C3"
          strokeWidth=".6"
        />
      </svg>
      {locations.map((l) => {
        const live = !activeIds || activeIds.includes(l.location_id);
        return (
          <div
            key={l.location_id}
            style={pos(l)}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            <span className="relative flex items-center gap-1 rounded-full bg-espresso px-2 py-1 text-[10px] font-bold text-cream shadow-card">
              {live && (
                <span
                  className="size-1.5 rounded-full bg-emerald"
                  aria-hidden
                />
              )}
              {l.location_id.replace("LOC-", "L")}
            </span>
          </div>
        );
      })}
      <span className="absolute bottom-2 left-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-muted">
        Peta area operasional • skematis
      </span>
    </div>
  );
}
