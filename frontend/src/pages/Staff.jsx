import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import { useResource } from "../lib/adminData.js";
import {
  MENU_PLACEHOLDER,
  endShift,
  getCurrentShift,
  getDayTransactions,
  getStaffLocations,
  jamWib,
  localTxId,
  startShift,
  submitTransaction,
  tanggalPanjang,
  toList,
  useClosingClock,
  useRemote,
} from "../lib/staffData.js";
import { rupiah } from "../lib/format.js";
import Icon from "../components/Icon.jsx";
import PlaceholderBadge from "../components/PlaceholderBadge.jsx";
import StaffHeader, { useOnline } from "../components/staff/StaffHeader.jsx";
import {
  BlockedNotice,
  LocationCard,
  ShiftPanel,
} from "../components/staff/OpsCards.jsx";
import {
  BatchList,
  CategoryChips,
  MenuGrid,
  ModeTabs,
  OrderPanel,
  PaymentPicker,
  StockNotice,
} from "../components/staff/Pos.jsx";
import {
  Banner,
  LocationDenied,
  ReceiptSheet,
} from "../components/staff/Overlays.jsx";
import {
  ClosingNotice,
  EndShiftSheet,
  ShiftResultSheet,
  StartShiftSheet,
} from "../components/staff/Shift.jsx";
import HistoryPanel from "../components/staff/History.jsx";
import {
  NotificationBell,
  NotificationSheet,
  describeNotification,
  useNotifications,
} from "../components/staff/Notifications.jsx";
import { useLocationSharing } from "../lib/useLocationSharing.js";

// Hanya saat `npm run dev`: /staf?preview=1 melewati login supaya bisa dipratinjau di banyak ukuran HP.
const DEMO_USER = {
  full_name: "Rani",
  role: "staff",
  assigned_cart_id: "CRT-01",
};
const DEMO_CART = {
  cart_name: "Gerobak Sewu 01",
  default_mode: "mangkal",
  home_location_id: "LOC-02",
  home_location_name: "Tiban Centre (Jl. Gajah Mada)",
  unit_type: "gerobak_keliling",
};

function nearestLocationId(locations, coordinates) {
  if (!coordinates) return null;
  const valid = locations.filter(
    (location) =>
      Number.isFinite(Number(location.latitude)) &&
      Number.isFinite(Number(location.longitude)),
  );
  if (!valid.length) return null;
  const radians = (value) => (value * Math.PI) / 180;
  const distance = (location) => {
    const lat = Number(location.latitude);
    const lng = Number(location.longitude);
    const dLat = radians(lat - coordinates.latitude);
    const dLng = radians(lng - coordinates.longitude);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(coordinates.latitude)) *
        Math.cos(radians(lat)) *
        Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.asin(Math.sqrt(h));
  };
  return valid.reduce((nearest, location) =>
    !nearest || distance(location) < distance(nearest) ? location : nearest,
  ).location_id;
}

/** Biarkan konten sampai ke area notch/poni HP hanya selama halaman staf terbuka (admin tidak terpengaruh). */
function useViewportCover() {
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    const old = meta.getAttribute("content");
    meta.setAttribute(
      "content",
      "width=device-width, initial-scale=1.0, viewport-fit=cover",
    );
    return () => meta.setAttribute("content", old);
  }, []);
}

export default function StaffPortal() {
  const { user: authUser, logout } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const preview = import.meta.env.DEV && params.get("preview") === "1";
  const user = authUser ?? (preview ? DEMO_USER : null);
  useViewportCover();

  const online = useOnline();
  // Data contoh HANYA untuk pratinjau dev (?preview=1). Di produksi, endpoint hilang = error jelas.
  const realOnly = (r, label) =>
    !preview && r.isPlaceholder
      ? {
          ...r,
          data: null,
          isPlaceholder: false,
          error: `${label} belum tersedia di server.`,
        }
      : r;
  const menuRes = realOnly(
    useResource("/menu", MENU_PLACEHOLDER),
    "Daftar menu",
  );
  const menu = useMemo(() => toList(menuRes.data, "menu"), [menuRes.data]);

  const [view, setView] = useState("kasir"); // "kasir" | "riwayat"
  const [previewActive, setPreviewActive] = useState(false);
  const [sheet, setSheet] = useState(null); // "start" | "end"
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [shiftResult, setShiftResult] = useState(null);
  const [mode, setMode] = useState("satuan");
  const [cat, setCat] = useState("Semua");
  const [qty, setQty] = useState({});
  const [batch, setBatch] = useState({});
  const [payment, setPayment] = useState("Tunai");
  const [invalid, setInvalid] = useState(false);
  const [banner, setBanner] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [deniedOpen, setDeniedOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);

  // Status shift & transaksi hari ini berasal dari SERVER (satu-satunya sumber kebenaran).
  const skipNet = !user || preview;
  const shiftRes = useRemote(getCurrentShift, [], {
    skip: skipNet,
    key: "shift",
  });
  const locationsRes = useRemote(getStaffLocations, [], {
    skip: skipNet,
    key: "locations",
  });
  const snap = shiftRes.data;
  const activeShift = snap?.shift ?? null;
  const cart = snap?.cart ?? (preview ? DEMO_CART : null);
  const fixedLocation = cart?.unit_type === "outlet_tetap";
  const today = snap?.wib?.date;
  const dayRes = useRemote(() => getDayTransactions(today), [today], {
    skip: skipNet || !today,
    key: today && `tx:${today}`,
  });
  const clock = useClosingClock(snap);
  const [notifOpen, setNotifOpen] = useState(false);
  const [seenSnap, setSeenSnap] = useState(() => new Set()); // status baca saat panel dibuka
  const active = preview ? previewActive : !!activeShift;
  const reloadShift = shiftRes.reload;
  const reloadDay = dayRes.reload;

  // Kabar baru (shift berakhir / keputusan admin): tampilkan toast lalu segarkan data layar.
  const notifs = useNotifications(authUser?.user_id, {
    enabled: !!authUser && !preview,
    onAuthChange: (ok) => {
      setBanner(
        ok
          ? {
              kind: "success",
              text: "Izin berjualan gerobak Anda dipulihkan admin.",
            }
          : {
              kind: "error",
              text: "Izin berjualan dicabut admin. Anda tidak dapat berjualan. Hubungi pemilik/admin.",
            },
      );
      reloadShift();
    },
    onNew: (fresh) => {
      const n = fresh[0];
      const d = describeNotification(n);
      setBanner({
        kind:
          n.kind === "request_decided" && n.status === "approved"
            ? "success"
            : "error",
        text: d.toast ?? d.title,
      });
      reloadShift();
      reloadDay();
    },
  });

  // Jam closing terlewati saat halaman terbuka: muat ulang agar status kunci mengikuti server.
  useEffect(() => {
    if (clock?.closed && snap && !snap.closing.is_closed) {
      reloadShift();
      reloadDay();
    }
  }, [clock?.closed]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kembali dari tab Riwayat: ringkasan shift harus ikut perubahan.
  useEffect(() => {
    if (view === "kasir" && today) reloadDay();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const shiftRows = useMemo(
    () =>
      (dayRes.data?.rows ?? []).filter(
        (r) => activeShift && r.shift_id === activeShift.shift_id,
      ),
    [dayRes.data, activeShift],
  );
  const shift = {
    items: shiftRows.reduce((s, r) => s + r.qty, 0),
    omzet: shiftRows.reduce((s, r) => s + r.total_price, 0),
    count: shiftRows.length,
    last: shiftRows[0] ? `${shiftRows[0].time} WIB` : "",
  };
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 3200);
    return () => clearTimeout(t);
  }, [banner]);

  const byId = useMemo(
    () => Object.fromEntries(menu.map((m) => [m.menu_id, m])),
    [menu],
  );
  const current = mode === "satuan" ? qty : batch;
  const lines = useMemo(
    () =>
      Object.entries(current)
        .filter(([id, n]) => n > 0 && byId[id])
        .map(([id, n]) => ({
          menu_id: id,
          qty: n,
          name: byId[id].menu_name,
          price: byId[id].price,
        })),
    [current, byId],
  );
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);

  // Keranjang tidak boleh melebihi sisa stok bawaan (server tetap memeriksa ulang saat simpan).
  const stok = activeShift?.stok;
  const room = (unit, cart = current) => {
    if (!stok) return Infinity;
    const picked = Object.entries(cart).reduce(
      (s, [id, n]) => s + (byId[id]?.unit_type === unit ? n : 0),
      0,
    );
    return (unit === "botol" ? stok.botol_sisa : stok.cup_sisa) - picked;
  };
  const clampQty = (cart, id, n) => {
    const max = (cart[id] ?? 0) + Math.max(0, room(byId[id]?.unit_type, cart));
    return { ...cart, [id]: Math.min(100, max, Math.max(0, n || 0)) };
  };
  const step = (id, d) => setQty((q) => clampQty(q, id, (q[id] ?? 0) + d));
  const setBatchQty = (id, n) => setBatch((b) => clampQty(b, id, n));

  // Toggle lokasi live: menyala otomatis tiap shift baru, pilihan "mati" bertahan saat refresh.
  const [liveOffShift, setLiveOffShift] = useState(() => {
    try {
      return sessionStorage.getItem("ks_live_off");
    } catch {
      return null;
    }
  });
  const liveOn = !activeShift || liveOffShift !== activeShift.shift_id;
  const setLive = (on) => {
    const value = on ? null : activeShift?.shift_id;
    setLiveOffShift(value);
    try {
      value
        ? sessionStorage.setItem("ks_live_off", value)
        : sessionStorage.removeItem("ks_live_off");
    } catch {
      /* abaikan */
    }
  };

  // Selama shift aktif, posisi GPS dikirim terus ke server -> tampil live di peta customer.
  const {
    gps,
    coordinates,
    refresh: updateGps,
  } = useLocationSharing({
    enabled:
      !!activeShift && liveOn && !preview && !fixedLocation && !clock?.closed,
    onDenied: () => setDeniedOpen(true),
    onShiftGone: () => {
      reloadShift();
    },
  });

  // Izin berjualan dari admin: info terbaru dari polling notifikasi, cadangan dari data shift.
  const blocked = (notifs.authorized ?? cart?.is_authorized ?? true) === false;

  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;

  const visible = menu.filter((m) => cat === "Semua" || m.category === cat);
  const cartName = !user.assigned_cart_id
    ? "Gerobak"
    : fixedLocation
      ? "Outlet"
      : `Gerobak ${user.assigned_cart_id.replace("CRT-", "")}`;

  const save = async () => {
    if (!active) {
      setInvalid(true);
      setBanner({
        kind: "error",
        text: "Mulai shift terlebih dahulu untuk mencatat transaksi.",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (blocked) {
      setBanner({
        kind: "error",
        text: "Izin berjualan dicabut admin. Hubungi pemilik/admin.",
      });
      return;
    }
    if (!lines.length || saving) return;
    if (clock?.closed) {
      setBanner({
        kind: "error",
        text: `Sudah lewat jam closing (${clock.closingTime}).`,
      });
      return;
    }
    setInvalid(false);
    setSaving(true);
    try {
      const payload = {
        mode,
        location_id: activeShift?.location_id,
        payment_method: payment,
        items: lines.map(({ menu_id, qty: q }) => ({ menu_id, qty: q })),
      };
      // Pratinjau dev tanpa login: struk lokal bertanda demo. Selain itu SELALU ke server.
      const res = preview ? { demo: true } : await submitTransaction(payload);
      seq.current += 1;
      const time = jamWib();
      setReceipt({
        id: res.transaction_id
          ? `#${res.transaction_id}${res.transaction_ids?.length > 1 ? ` (+${res.transaction_ids.length - 1})` : ""}`
          : localTxId(seq.current),
        demo: res.demo,
        qty: totalQty,
        total: res.total_price ?? total,
        lines,
        payment,
        mode,
        time,
      });
      reloadDay();
      reloadShift();
    } catch (e) {
      setBanner({
        kind: "error",
        text: e.message || "Gagal menyimpan. Coba lagi.",
      });
      // shift/closing berubah di server (mis. sudah closing): sinkronkan tampilan
      if (e.status === 409 || e.status === 403) reloadShift();
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setReceipt(null);
    mode === "satuan" ? setQty({}) : setBatch({});
  };

  const cantSave =
    saving || blocked || !!clock?.closed || (totalQty === 0 && active);

  const notify = (kind, text) => setBanner({ kind, text });
  const locationName = fixedLocation
    ? (cart?.home_location_name ?? "Lokasi outlet belum diatur")
    : "Lokasi diambil dari GPS";

  const toggleShift = (on) => {
    if (sheetBusy) return;
    if (preview) {
      setPreviewActive(on);
      if (on) setInvalid(false);
      return;
    }
    setSheetError("");
    if (on) {
      if (blocked) {
        setBanner({
          kind: "error",
          text: "Izin berjualan dicabut admin. Anda tidak dapat memulai shift. Hubungi pemilik/admin.",
        });
        return;
      }
      if (clock?.closed) {
        setBanner({
          kind: "error",
          text: `Sudah lewat jam closing (${clock.closingTime}). Shift baru tidak bisa dimulai.`,
        });
        return;
      }
      setInvalid(false);
      setSheet("start");
    } else if (activeShift) {
      reloadShift(); // stok terbaru dari server
      setSheet("end");
    }
  };

  const submitStart = async (inputs) => {
    setSheetBusy(true);
    setSheetError("");
    try {
      const locationInputs =
        !fixedLocation && coordinates
          ? {
              latitude: coordinates.latitude,
              longitude: coordinates.longitude,
            }
          : {};
      const locationId = fixedLocation
        ? (cart?.home_location_id ??
          toList(locationsRes.data, "locations")[0]?.location_id)
        : (nearestLocationId(
            toList(locationsRes.data, "locations"),
            coordinates,
          ) ??
          cart?.home_location_id ??
          toList(locationsRes.data, "locations")[0]?.location_id);
      await startShift({
        ...inputs,
        ...(locationId ? { location_id: locationId } : {}),
        ...locationInputs,
      });
      setSheet(null);
      setBanner({ kind: "success", text: "Shift dimulai. Selamat jualan!" });
      reloadShift();
      reloadDay();
    } catch (e) {
      setSheetError(e.message);
      if (e.status === 409) reloadShift();
    } finally {
      setSheetBusy(false);
    }
  };

  const submitEnd = async (payload) => {
    setSheetBusy(true);
    setSheetError("");
    try {
      const r = await endShift(payload);
      setSheet(null);
      setShiftResult(r);
      reloadShift();
      reloadDay();
    } catch (e) {
      setSheetError(e.message);
      if (e.status === 409) reloadShift();
    } finally {
      setSheetBusy(false);
    }
  };

  const out = () => {
    logout();
    nav("/login");
  };

  return (
    <div className="min-h-dvh bg-cream">
      <StaffHeader
        cartLabel={cartName}
        name={`${user.full_name} · Staf`}
        online={online}
        onLogout={out}
        bell={
          preview ? null : (
            <NotificationBell
              count={notifs.unseenCount}
              onClick={() => {
                setSeenSnap(notifs.seen);
                setNotifOpen(true);
                notifs.markAllSeen();
              }}
            />
          )
        }
      />

      {banner && (
        <div className="pointer-events-none fixed inset-x-3 top-[4.5rem] z-40 mx-auto max-w-md sm:top-20">
          <Banner kind={banner.kind}>{banner.text}</Banner>
        </div>
      )}

      <main className="mx-auto max-w-[1200px] px-3 pb-44 pt-4 xs:px-4 sm:px-6 sm:pt-7 lg:pb-12">
        {!preview && shiftRes.error && !snap && (
          <p
            role="alert"
            className="mb-3 rounded-xl bg-red-soft p-4 text-center text-sm font-medium text-red"
          >
            {shiftRes.error}{" "}
            <button
              type="button"
              onClick={reloadShift}
              className="font-bold underline"
            >
              Coba lagi
            </button>
          </p>
        )}
        {blocked && <BlockedNotice active={active} />}
        <ClosingNotice clock={clock} />

        <div className="mb-3 lg:mb-4 lg:flex lg:items-end lg:justify-between lg:gap-5">
          <div className="mb-4 lg:mb-0">
            <h1 className="text-[1.5rem] leading-tight text-espresso sm:text-[2rem]">
              Selamat jualan, {user.full_name}!
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-muted">
              <Icon name="calendar" size={14} /> {tanggalPanjang()}
            </p>
          </div>

          <div
            role="tablist"
            className="grid grid-cols-2 gap-1 rounded-xl bg-sand p-1 lg:w-80 lg:shrink-0"
          >
            {[
              ["kasir", "Kasir"],
              ["riwayat", "Riwayat Harian"],
            ].map(([v, label]) => (
              <button
                key={v}
                role="tab"
                type="button"
                aria-selected={view === v}
                disabled={v === "riwayat" && !today}
                onClick={() => setView(v)}
                className={`h-11 rounded-lg text-sm font-bold transition-all focus-visible:outline-2 focus-visible:outline-amber disabled:opacity-50 ${
                  view === v
                    ? "bg-espresso text-cream shadow-card"
                    : "text-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {view === "riwayat" && today ? (
          <HistoryPanel
            today={today}
            menu={menu}
            notify={notify}
            onChanged={() => {
              reloadDay();
              reloadShift();
            }}
          />
        ) : (
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
            <aside className="contents min-w-0 flex-col gap-3 lg:flex lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1 lg:[scrollbar-width:thin]">
              <ShiftPanel
                active={active}
                shift={activeShift}
                invalid={invalid && !active}
                omzet={rupiah(shift.omzet)}
                count={shift.count}
                last={shift.last}
                blocked={blocked}
                onStart={() => toggleShift(true)}
                onEnd={() => toggleShift(false)}
              />
              <div className="hidden lg:block">
                <OrderPanel
                  batch={mode === "batch"}
                  lines={lines}
                  total={total}
                  totalQty={totalQty}
                  payment={payment}
                  onPayment={setPayment}
                  onSave={save}
                  saving={saving}
                  disabled={cantSave}
                />
              </div>
            </aside>

            <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
              <LocationCard
                fixedLocation={fixedLocation}
                locationName={locationName}
                gps={gps}
                onUpdateGps={updateGps}
                canToggle={!!activeShift && !clock?.closed}
                liveOn={liveOn}
                onLiveChange={setLive}
              />
              <section className="min-w-0 rounded-2xl bg-white p-3 shadow-card xs:p-3.5 sm:p-5">
                <PlaceholderBadge
                  show={menuRes.isPlaceholder}
                  endpoint="GET /api/v1/menu"
                />
                <ModeTabs mode={mode} onMode={setMode} />
                <StockNotice stok={stok} shift={activeShift} />

                {menuRes.loading ? (
                  <p className="mt-4 rounded-xl bg-cream p-6 text-center text-sm text-muted">
                    Memuat menu…
                  </p>
                ) : menuRes.error ? (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl bg-red-soft p-4 text-center text-sm font-medium text-red"
                  >
                    {menuRes.error}
                  </p>
                ) : mode === "satuan" ? (
                  <>
                    <CategoryChips value={cat} onChange={setCat} />
                    <MenuGrid
                      items={visible}
                      qty={qty}
                      onStep={step}
                      room={room}
                    />
                  </>
                ) : (
                  <BatchList
                    items={menu}
                    qty={batch}
                    onSet={setBatchQty}
                    room={room}
                  />
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      {view === "kasir" && (
        <section
          aria-label="Ringkasan checkout"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 rounded-t-2xl border-t border-line bg-white shadow-float lg:hidden"
        >
          <div className="mx-auto max-w-xl space-y-2 px-3 py-3 xs:px-4">
            <PaymentPicker compact value={payment} onChange={setPayment} />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-muted">
                  {totalQty} item
                </div>
                <div className="truncate text-xl font-extrabold tabular-nums text-espresso">
                  {rupiah(total)}
                </div>
              </div>
              <button
                type="button"
                onClick={save}
                disabled={cantSave}
                className="bg-gradient-amber h-12 shrink-0 rounded-xl px-5 text-[15px] font-bold text-white shadow-cta active:scale-[.97] disabled:opacity-50"
              >
                {saving ? "Menyimpan…" : "Simpan Transaksi"}
              </button>
            </div>
          </div>
        </section>
      )}

      {sheet === "start" && (
        <StartShiftSheet
          defaultMode={cart?.default_mode}
          locationName={locationName}
          fixedLocation={fixedLocation}
          busy={sheetBusy}
          error={sheetError}
          onSubmit={submitStart}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "end" && activeShift && (
        <EndShiftSheet
          shift={activeShift}
          loading={shiftRes.loading}
          onCheckHistory={() => {
            setSheet(null);
            setView("riwayat");
          }}
          busy={sheetBusy}
          error={sheetError}
          onSubmit={submitEnd}
          onClose={() => setSheet(null)}
        />
      )}
      {shiftResult && (
        <ShiftResultSheet
          result={shiftResult}
          onClose={() => setShiftResult(null)}
        />
      )}
      {notifOpen && (
        <NotificationSheet
          items={notifs.items}
          seen={seenSnap}
          onClose={() => setNotifOpen(false)}
        />
      )}
      {receipt && <ReceiptSheet tx={receipt} onNew={reset} />}
      {deniedOpen && (
        <LocationDenied
          onClose={() => setDeniedOpen(false)}
          onRetry={() => {
            setDeniedOpen(false);
            updateGps();
          }}
        />
      )}
    </div>
  );
}
