import { useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { EP } from "../../lib/endpoints.js";
import Switch from "../Switch.jsx";

// Sakelar ini hanya mengatur apakah gerobak terlihat di peta publik.
// Perubahan disimpan ke DB (PATCH /admin/carts/:cart_id/authorization); bila gagal, saklar dikembalikan.
// compact: untuk kartu (label mengikuti lebar teks, rata kiri); default: untuk tabel (lebar label dikunci).
export default function CartAuthToggle({
  cartId,
  name,
  initial,
  onChanged,
  compact = false,
}) {
  const [on, setOn] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // Data armada di-reload berkala; ikuti nilai terbaru dari DB selama tidak sedang menyimpan.
  useEffect(() => {
    if (!busy) setOn(Boolean(initial));
  }, [initial, busy]);
  const change = async (v) => {
    setBusy(true);
    setErr("");
    setOn(v);
    try {
      await api(EP.cartAuth(cartId), {
        method: "PATCH",
        body: JSON.stringify({ allowed: v }),
      });
      onChanged?.(cartId, v);
    } catch (e) {
      setOn(!v);
      setErr(e.message || "Gagal menyimpan");
    } finally {
      setBusy(false);
    }
  };
  return (
    <span
      className={`inline-flex items-center gap-2.5 ${compact ? "w-full justify-between" : "justify-end"} ${busy ? "opacity-60" : ""}`}
    >
      {/* Tabel: lebar label dikunci & tidak boleh turun baris, jadi saklar selalu sejajar
          di kolom yang sama, baik saat "Tampil di peta" maupun "Disembunyikan dari peta". */}
      <span
        role={err ? "alert" : undefined}
        className={`text-xs font-semibold ${compact ? "text-left" : "w-[9.5rem] whitespace-nowrap text-right"} ${err ? "text-red" : on ? "text-emerald" : "text-muted"}`}
      >
        {err || (on ? "Tampil di peta" : "Disembunyikan dari peta")}
      </span>
      <Switch
        on={on}
        onChange={(v) => !busy && change(v)}
        label={`Izin tampil ${name}`}
      />
    </span>
  );
}
