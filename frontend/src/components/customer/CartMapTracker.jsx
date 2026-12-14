import { useEffect, useMemo, useRef, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import Icon from "../Icon.jsx";
import SectionHead from "./SectionHead.jsx";
import { agoLabel } from "../../lib/liveCarts.js";
import { distanceKm, jarakLabel } from "../../lib/geo.js";

const BATAM_CENTER = [1.118, 104.005];
const NEAR_KM = 100; // di atas jarak ini, lokasi pengguna dianggap "di luar area gerobak"
const mapsUrl = (c) =>
  `https://www.google.com/maps/search/?api=1&query=${c.coords[0]},${c.coords[1]}`;

/** Peta menyesuaikan diri: awalnya memuat semua gerobak, lalu terbang ke pilihan / lokasi pengguna. */
function MapController({ carts, selected, selectedId, userPos }) {
  const map = useMap();
  const fitted = useRef(false);
  const ulat = userPos?.[0];
  const ulng = userPos?.[1];

  // Tampilan awal: semua gerobak terlihat sekaligus (sekali saja, bukan tiap posisi live berubah).
  useEffect(() => {
    if (fitted.current || carts.length === 0) return;
    fitted.current = true;
    if (carts.length === 1) return;
    map.fitBounds(
      carts.map((c) => c.coords),
      { padding: [36, 36], maxZoom: 14, animate: false },
    );
  }, [carts, map]);

  // Terbang hanya saat pilihan berganti, atau lokasi pengguna berubah DAN pengguna memang di sekitar
  // gerobak. Kalau pengguna jauh (mis. di luar Batam), peta tetap di tempatnya, tidak ditarik ke sana.
  const prevSel = useRef(null);
  useEffect(() => {
    if (!selectedId || !selected?.coords) return;
    const selChanged = prevSel.current !== selectedId;
    prevSel.current = selectedId;
    const near = userPos && distanceKm(userPos, selected.coords) <= NEAR_KM;
    if (near && selected.status === "aktif") {
      map.flyToBounds([userPos, selected.coords], {
        padding: [60, 60],
        maxZoom: 15,
        duration: 1.1,
      });
    } else if (selChanged) {
      map.flyTo(selected.coords, 15, { duration: 1.1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, ulat, ulng, map]);

  return null;
}

function createCartIcon(cart, isSelected) {
  const isActive = cart.status === "aktif";
  const bgColor = isActive ? (isSelected ? "#E67E22" : "#3E2723") : "#9CA3AF";
  const fg = isSelected && isActive ? "#2C1E16" : "#FFFFFF";
  const ringStyle = isSelected
    ? "box-shadow: 0 0 0 5px rgba(230, 126, 34, 0.32), 0 8px 16px rgba(0,0,0,0.25); transform: scale(1.12);"
    : "box-shadow: 0 4px 12px rgba(0,0,0,0.2);";
  const statusDot = isActive
    ? '<span style="position:absolute;top:-2px;right:-2px;width:10px;height:10px;background:#27AE60;border:2px solid #fff;border-radius:9999px;"></span>'
    : "";

  return L.divIcon({
    className: "kopi-sewu-marker",
    html: `<div style="position:relative;width:42px;height:42px;border-radius:14px;background:${bgColor};color:${fg};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;border:2.5px solid #fff;transition:all .2s ease;${ringStyle}">${cart.id}${statusDot}</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

function StatusPill({ active }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
        active ? "bg-emerald-soft text-emerald" : "bg-sand text-muted"
      }`}
    >
      <span
        className={`size-1.5 rounded-full ${active ? "bg-emerald" : "bg-muted/50"}`}
      />
      {active ? "Mangkal" : "Tutup"}
    </span>
  );
}

function SelectedCard({ cart, nowMs, copied, onCopy }) {
  const active = cart.status === "aktif";
  const [title, place] = cart.name.split(" • ");
  return (
    <div
      className="rounded-3xl bg-white p-4 shadow-card sm:p-5"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid size-12 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${
            active ? "bg-amber text-dark" : "bg-sand text-muted"
          }`}
        >
          {cart.id}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-sans text-[17px] font-extrabold leading-tight text-espresso">
            {title}
          </h3>
          {place && (
            <p className="mt-0.5 truncate text-sm font-medium text-muted">
              {place}
              {cart.km != null && ` · ${jarakLabel(cart.km)} dari kamu`}
            </p>
          )}
        </div>
        <StatusPill active={active} />
      </div>

      {active && cart.landmark && (
        <p className="mt-4 flex items-start gap-2 text-[14px] font-semibold leading-snug text-espresso">
          <Icon
            name="pin"
            size={16}
            className="mt-0.5 shrink-0 text-amber-deep"
          />
          <span>{cart.landmark}</span>
        </p>
      )}

      <div
        className={`${active ? "mt-3" : "mt-4"} flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] font-medium text-muted`}
      >
        <span className="inline-flex items-center gap-1.5">
          <Icon name="user" size={14} /> Barista {cart.barista}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Icon name="clock" size={14} /> {cart.openHours}
        </span>
        {active && cart.live && cart.updatedAt && (
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald" />
            Live · {agoLabel(cart.updatedAt, nowMs)}
          </span>
        )}
      </div>

      {!active && (
        <p className="mt-3 rounded-2xl bg-sand px-3.5 py-2.5 text-[13px] leading-snug text-muted">
          Gerobak sedang tutup. Titik abu-abu di peta hanya perkiraan area
          biasanya mangkal, bukan posisi saat ini.
        </p>
      )}

      {active && (
        <div className="mt-4 grid grid-cols-[1.35fr_1fr] gap-2.5">
          <a
            href={mapsUrl(cart)}
            target="_blank"
            rel="noreferrer"
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-espresso text-[14px] font-bold text-cream transition active:scale-[.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <Icon name="navigation" size={16} /> Buka Maps
          </a>
          <button
            type="button"
            onClick={onCopy}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-sand text-[14px] font-bold text-espresso transition active:scale-[.98] focus-visible:outline-2 focus-visible:outline-amber"
          >
            {copied ? (
              <>
                <Icon name="check" size={15} className="text-emerald" />
                <span className="text-emerald">Tersalin</span>
              </>
            ) : (
              <>
                <Icon name="copy" size={15} /> Salin
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

function CartRow({ cart, onPick }) {
  const active = cart.status === "aktif";
  const [title, place] = cart.name.split(" • ");
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-white px-3 py-2.5 text-left transition active:scale-[.99] hover:border-amber focus-visible:outline-2 focus-visible:outline-amber"
    >
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-xl text-xs font-extrabold ${
          active ? "bg-espresso text-cream" : "bg-sand text-muted"
        }`}
      >
        {cart.id}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[14px] font-bold text-espresso">
          {title}
          {place && <span className="font-medium text-muted"> · {place}</span>}
        </span>
        <span
          className={`mt-0.5 flex items-center gap-1.5 text-xs font-semibold ${
            active ? "text-emerald" : "text-muted"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${active ? "bg-emerald" : "bg-muted/50"}`}
          />
          {active ? "Mangkal" : "Tutup"}
          {active && cart.km != null && (
            <span className="font-medium text-muted">
              · {jarakLabel(cart.km)}
            </span>
          )}
        </span>
      </span>
      <Icon name="arrowRight" size={16} className="shrink-0 text-muted" />
    </button>
  );
}

const LOC_NOTE = {
  denied:
    "Izin lokasi ditolak. Aktifkan izin lokasi di browser, atau pilih gerobak dari daftar.",
  unsupported: "Browser ini tidak mendukung lokasi. Pilih gerobak dari daftar.",
  error: "Lokasimu belum terbaca. Coba lagi, atau pilih gerobak dari daftar.",
};

export default function CartMapTracker({
  carts,
  loading = false,
  error = "",
  connected = false,
  onRetry,
  selectedId = null,
  onSelect,
  userPos = null,
  locStatus = "idle",
  onLocate,
}) {
  const [filterStatus, setFilterStatus] = useState("semua");
  const [copiedId, setCopiedId] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const mapBoxRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 10000);
    return () => clearInterval(t);
  }, []);

  // Urutan: yang buka dulu, lalu terdekat dari pengguna (kalau lokasinya diketahui)
  const sorted = useMemo(() => {
    const withKm = carts.map((c) => ({
      ...c,
      km: userPos ? distanceKm(userPos, c.coords) : null,
    }));
    return withKm.sort((a, b) => {
      const aa = a.status === "aktif";
      const ba = b.status === "aktif";
      if (aa !== ba) return aa ? -1 : 1;
      if (a.km != null && b.km != null) return a.km - b.km;
      return 0;
    });
  }, [carts, userPos]);

  const activeCount = sorted.filter((c) => c.status === "aktif").length;
  const closedCount = sorted.length - activeCount;
  const filtered = sorted.filter(
    (c) => filterStatus === "semua" || c.status === filterStatus,
  );
  const selected =
    filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null;
  const others = filtered.filter((c) => c.id !== selected?.id);

  const handleCopy = async () => {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(
        `${selected.name} — ${selected.landmark}`,
      );
      setCopiedId(selected.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* clipboard ditolak: abaikan */
    }
  };

  // Dari daftar di bawah peta: di HP bawa pengguna kembali ke peta supaya perubahannya terlihat.
  const pickFromList = (cart) => {
    onSelect?.(cart.id);
    if (window.matchMedia?.("(max-width: 1023px)").matches) {
      mapBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const nearestKm = userPos
    ? Math.min(...carts.map((c) => distanceKm(userPos, c.coords)), Infinity)
    : Infinity;
  const touch = L.Browser.mobile;
  const locating = locStatus === "locating";

  return (
    <section
      id="lokasi-gerobak"
      className="mx-auto max-w-[1120px] scroll-mt-20 px-4 py-8 sm:px-6 sm:py-12"
    >
      <SectionHead
        title="Gerobak yang buka di Batam"
        subtitle="Ketuk pin di peta atau pilih dari daftar untuk melihat patokan lokasinya."
        right={
          <div
            className="grid grid-cols-3 gap-1 rounded-full bg-sand p-1 md:w-auto"
            role="tablist"
            aria-label="Filter status gerobak"
          >
            {[
              { key: "semua", label: "Semua", n: sorted.length },
              { key: "aktif", label: "Mangkal", n: activeCount },
              { key: "tutup", label: "Tutup", n: closedCount },
            ].map((tab) => (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={filterStatus === tab.key}
                onClick={() => setFilterStatus(tab.key)}
                className={`h-10 rounded-full px-4 text-[13px] font-bold transition-all focus-visible:outline-2 focus-visible:outline-amber ${
                  filterStatus === tab.key
                    ? "bg-espresso text-cream shadow-card"
                    : "text-muted"
                }`}
              >
                {tab.label}
                <span className="ml-1.5 font-medium tabular-nums opacity-70">
                  {tab.n}
                </span>
              </button>
            ))}
          </div>
        }
      />

      {error && !carts.length && (
        <p
          role="alert"
          className="mb-3 rounded-2xl bg-red-soft p-4 text-center text-sm font-medium text-red"
        >
          Gagal memuat lokasi gerobak: {error}{" "}
          <button
            type="button"
            onClick={onRetry}
            className="font-bold underline"
          >
            Coba lagi
          </button>
        </p>
      )}
      {!loading && !error && activeCount === 0 && (
        <p
          role="status"
          className="mb-3 rounded-2xl bg-sand p-4 text-center text-sm font-semibold text-espresso"
        >
          Belum ada gerobak yang buka. Titik di peta adalah lokasi yang biasa
          dipakai.
        </p>
      )}
      {userPos && carts.length > 0 && nearestKm > NEAR_KM && (
        <p
          role="status"
          className="mb-3 rounded-2xl bg-amber-soft p-4 text-center text-sm font-semibold text-amber-deep"
        >
          Lokasimu sekitar {Math.round(nearestKm).toLocaleString("id-ID")} km
          dari gerobak terdekat, jadi peta tetap menampilkan Batam.
        </p>
      )}
      {LOC_NOTE[locStatus] && (
        <p
          role="status"
          className="mb-3 rounded-2xl bg-amber-soft p-4 text-center text-sm font-semibold text-amber-deep"
        >
          {LOC_NOTE[locStatus]}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
        <div
          ref={mapBoxRef}
          className="scroll-mt-24 rounded-3xl bg-white p-2.5 shadow-card sm:p-3 lg:col-span-7"
        >
          <div className="relative isolate h-[320px] w-full overflow-hidden rounded-[1.25rem] sm:h-[460px] lg:h-[520px]">
            <MapContainer
              center={BATAM_CENTER}
              zoom={12}
              scrollWheelZoom={false}
              // Peta bisa digeser langsung (mouse maupun satu jari); cubit dua jari untuk zoom.
              dragging
              touchZoom
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapController
                carts={filtered}
                selected={selected}
                selectedId={selectedId}
                userPos={userPos}
              />
              {filtered.map((cart) => (
                <Marker
                  key={cart.id}
                  position={cart.coords}
                  icon={createCartIcon(cart, selected?.id === cart.id)}
                  zIndexOffset={selected?.id === cart.id ? 1000 : 0}
                  eventHandlers={{ click: () => onSelect?.(cart.id) }}
                />
              ))}
              {userPos && (
                <>
                  <CircleMarker
                    center={userPos}
                    radius={20}
                    pathOptions={{
                      stroke: false,
                      fillColor: "#2F7DF6",
                      fillOpacity: 0.16,
                    }}
                  />
                  <CircleMarker
                    center={userPos}
                    radius={8}
                    pathOptions={{
                      color: "#fff",
                      weight: 3,
                      fillColor: "#2F7DF6",
                      fillOpacity: 1,
                    }}
                  />
                </>
              )}
            </MapContainer>

            <button
              type="button"
              onClick={onLocate}
              disabled={locating}
              className="absolute right-3 top-3 z-[500] inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-bold text-espresso shadow-float transition active:scale-[.97] disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-amber"
            >
              {locating ? (
                <span className="size-4 animate-spin rounded-full border-2 border-espresso/25 border-t-espresso" />
              ) : (
                <Icon name="navigation" size={15} className="text-amber-deep" />
              )}
              {locating
                ? "Mencari…"
                : userPos
                  ? "Perbarui lokasi"
                  : "Lokasi saya"}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1.5 pb-0.5 pt-3 text-[12px] font-medium text-muted">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald" /> Mangkal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-black/25" /> Tutup
              </span>
              {userPos && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#2F7DF6]" /> Kamu
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`size-2 rounded-full ${connected ? "animate-pulse bg-emerald" : "bg-amber"}`}
              />
              {touch
                ? "Geser peta, cubit untuk zoom"
                : connected
                  ? "Terhubung langsung"
                  : "Diperbarui berkala"}
            </span>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {loading && !carts.length ? (
            <div className="h-64 animate-pulse rounded-3xl bg-white shadow-card" />
          ) : selected ? (
            <SelectedCard
              cart={selected}
              nowMs={nowMs}
              copied={copiedId === selected.id}
              onCopy={handleCopy}
            />
          ) : (
            carts.length > 0 && (
              <p className="rounded-3xl bg-white p-6 text-center text-sm text-muted shadow-card">
                Tidak ada gerobak dengan status ini.
              </p>
            )
          )}

          {others.length > 0 && (
            <div>
              <h3 className="mb-2 px-1 font-sans text-sm font-bold text-espresso">
                Gerobak lainnya
              </h3>
              <div className="space-y-2 lg:max-h-[280px] lg:overflow-y-auto lg:pr-1">
                {others.map((cart) => (
                  <CartRow
                    key={cart.id}
                    cart={cart}
                    onPick={() => pickFromList(cart)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
