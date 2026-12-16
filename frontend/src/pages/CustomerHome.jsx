import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLiveCarts } from "../lib/liveCarts";
import { api } from "../lib/api";
import { distanceKm } from "../lib/geo";
import { smoothScrollTo } from "../lib/smoothScroll";
import CustomerLayout from "../layouts/CustomerLayout";
import HeroSection from "../components/customer/HeroSection";
import CartMapTracker from "../components/customer/CartMapTracker";
import MenuCatalog from "../components/customer/MenuCatalog";
import MenuDetailModal from "../components/customer/MenuDetailModal";
import VisitGuideSection from "../components/customer/VisitGuideSection";

/** Menu publik dari DB (GET /api/v1/menu), tanpa token. */
function useMenu() {
  const [state, setState] = useState({ menus: [], loading: true, error: "" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    api("/menu", { auth: false })
      .then(
        (d) =>
          alive && setState({ menus: d.menu ?? [], loading: false, error: "" }),
      )
      .catch(
        (e) =>
          alive && setState({ menus: [], loading: false, error: e.message }),
      );
    return () => {
      alive = false;
    };
  }, [tick]);
  return { ...state, retry: () => setTick((t) => t + 1) };
}

export default function CustomerHome() {
  const [selectedMenu, setSelectedMenu] = useState(null);
  const { menus, loading, error, retry } = useMenu();

  const live = useLiveCarts();
  const activeCartCount = live.carts.filter((c) => c.status === "aktif").length;
  const totalCartCount = live.carts.length;

  // Pilihan gerobak & lokasi pengguna dipegang di sini: tombol "Cari gerobak terdekat" di hero
  // dan peta saling terhubung.
  const [selectedId, setSelectedId] = useState(null);
  const [userPos, setUserPos] = useState(null);
  const [locStatus, setLocStatus] = useState("idle");
  const cartsRef = useRef(live.carts);
  cartsRef.current = live.carts;

  useEffect(() => {
    document.title = "Kopi Sewu — Kopi keliling Kota Batam";
  }, []);

  const locate = useCallback(() => {
    // Hanya gulir ke peta bila belum terlihat; tekan "Perbarui lokasi" di peta tidak menggeser halaman.
    const box = document.getElementById("lokasi-gerobak");
    const r = box?.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const inView = r && r.top < vh * 0.55 && r.bottom > vh * 0.35;
    if (!inView) smoothScrollTo(null, "lokasi-gerobak");
    if (!navigator.geolocation) {
      setLocStatus("unsupported");
      return;
    }
    setLocStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = [pos.coords.latitude, pos.coords.longitude];
        setUserPos(here);
        setLocStatus("ok");
        // Pilih gerobak yang sedang buka dan paling dekat
        const nearest = cartsRef.current
          .filter((c) => c.status === "aktif")
          .map((c) => ({ id: c.id, km: distanceKm(here, c.coords) }))
          .sort((a, b) => a.km - b.km)[0];
        if (nearest) setSelectedId(nearest.id);
      },
      (err) => setLocStatus(err.code === 1 ? "denied" : "error"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  return (
    <CustomerLayout
      activeCartCount={activeCartCount}
      totalCartCount={totalCartCount}
    >
      <HeroSection
        activeCartCount={activeCartCount}
        totalCartCount={totalCartCount}
        cartsLoading={live.loading}
        menus={menus}
        locStatus={locStatus}
        onLocate={locate}
        onSelectMenu={(menu) => setSelectedMenu(menu)}
      />

      <CartMapTracker
        carts={live.carts}
        loading={live.loading}
        error={live.error}
        connected={live.connected}
        onRetry={live.retry}
        selectedId={selectedId}
        onSelect={setSelectedId}
        userPos={userPos}
        locStatus={locStatus}
        onLocate={locate}
      />

      <MenuCatalog
        menus={menus}
        loading={loading}
        error={error}
        onRetry={retry}
        onSelectMenu={(menu) => setSelectedMenu(menu)}
      />

      <VisitGuideSection />

      <MenuDetailModal
        menu={selectedMenu}
        onClose={() => setSelectedMenu(null)}
      />
    </CustomerLayout>
  );
}
