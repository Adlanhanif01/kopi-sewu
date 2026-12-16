import { useState } from "react";
import { Navigate } from "react-router-dom";
import Icon from "../components/Icon.jsx";

// Hanya tersedia saat `npm run dev`. Setiap bingkai adalah iframe ber-lebar HP asli,
// jadi media query/breakpoint bekerja persis seperti di perangkat.
const DEVICES = [
  { name: "HP kecil (Android lama)", w: 320, h: 568 },
  { name: "iPhone SE", w: 375, h: 667 },
  { name: "Galaxy S / Android umum", w: 360, h: 800 },
  { name: "iPhone 14 / 15", w: 390, h: 844 },
  { name: "iPhone Pro Max", w: 430, h: 932 },
  { name: "Tablet / iPad mini", w: 768, h: 1024 },
];

export default function DevicePreview() {
  const [page, setPage] = useState("/staf?preview=1");
  const [scale, setScale] = useState(0.7);
  if (!import.meta.env.DEV) return <Navigate to="/" replace />;

  return (
    <main className="min-h-screen bg-sand p-4 sm:p-8">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3">
        <div>
          z``
          <h1 className="text-2xl text-espresso">Pratinjau Ukuran HP</h1>
          <p className="text-sm text-muted">
            Portal staf pada berbagai lebar layar. Hanya tampil di mode dev.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
          <select
            value={page}
            onChange={(e) => setPage(e.target.value)}
            className="h-10 rounded-lg border border-line bg-white px-3"
          >
            <option value="/staf?preview=1">Portal Staf</option>
            <option value="/">Login</option>
          </select>
          <label className="flex items-center gap-2 text-muted">
            <Icon name="phone" size={16} /> Skala {Math.round(scale * 100)}%
            <input
              type="range"
              min="0.4"
              max="1"
              step="0.05"
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <div className="mx-auto mt-6 flex max-w-[1400px] flex-wrap items-start gap-6">
        {DEVICES.map((d) => (
          <figure key={d.name} className="shrink-0">
            <figcaption className="mb-2 text-xs font-semibold text-espresso">
              {d.name}{" "}
              <span className="font-medium text-muted">
                {d.w}×{d.h}
              </span>
            </figcaption>
            <div
              className="overflow-hidden rounded-[1.5rem] bg-white shadow-float ring-1 ring-espresso/15"
              style={{ width: d.w * scale, height: d.h * scale }}
            >
              <iframe
                title={d.name}
                src={page}
                style={{
                  width: d.w,
                  height: d.h,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                  border: 0,
                }}
              />
            </div>
          </figure>
        ))}
      </div>
    </main>
  );
}
