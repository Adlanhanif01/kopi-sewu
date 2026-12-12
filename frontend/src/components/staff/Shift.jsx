import { useState } from "react";
import Icon from "../Icon.jsx";
import { Sheet } from "./Overlays.jsx";
import { rupiah } from "../../lib/format.js";

/** Peringatan jam closing: muncul 30 menit sebelum closing dan setelahnya. */
export function ClosingNotice({ clock }) {
  if (!clock) return null;
  if (clock.closed)
    return (
      <div
        role="status"
        className="mb-3 flex items-start gap-2.5 rounded-2xl border border-red/25 bg-red-soft p-3 text-sm text-red"
      >
        <Icon name="lock" size={18} className="mt-0.5" />
        <p className="font-semibold">
          Sudah lewat jam closing ({clock.closingTime}). Transaksi baru dan
          perubahan riwayat dikunci. Anda masih bisa menyelesaikan shift.
        </p>
      </div>
    );
  if (clock.minutesLeft <= 30)
    return (
      <div
        role="status"
        className="mb-3 flex items-start gap-2.5 rounded-2xl border border-amber/30 bg-amber-soft p-3 text-sm text-amber-deep"
      >
        <Icon name="clock" size={18} className="mt-0.5" />
        <p className="font-semibold">
          Jam closing {clock.closingTime} — {clock.minutesLeft} menit lagi.
          Setelah itu transaksi tidak bisa diubah. Selesaikan shift tepat waktu.
        </p>
      </div>
    );
  return null;
}

function NumberField({
  label,
  hint,
  value,
  onChange,
  autoFocus,
  placeholder = "0",
  max = 9,
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted">
        {label}
      </span>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        onFocus={(e) => e.target.select()}
        onChange={(e) =>
          onChange(e.target.value.replace(/\D/g, "").slice(0, max))
        }
        className="h-12 w-full rounded-xl border-2 border-line bg-white px-3.5 text-base font-bold tabular-nums text-espresso outline-none focus:border-amber"
      />
      {hint && (
        <span className="mt-1 block text-[11px] font-medium text-muted">
          {hint}
        </span>
      )}
    </label>
  );
}

function ErrorBox({ children }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="mt-3 rounded-xl bg-red-soft p-3 text-sm font-semibold text-red"
    >
      {children}
    </p>
  );
}

const primary =
  "bg-gradient-amber mt-4 h-14 w-full rounded-xl text-base font-bold text-white shadow-cta active:scale-[.98] disabled:opacity-50";
const ghost =
  "mt-2 h-12 w-full rounded-xl text-sm font-bold text-muted active:scale-[.98]";

export function StartShiftSheet({
  locationName,
  fixedLocation = false,
  defaultMode,
  busy,
  error,
  onSubmit,
  onClose,
}) {
  const [cups, setCups] = useState("");
  const [bottles, setBottles] = useState("");
  const [mode, setMode] = useState(
    fixedLocation ? "tetap" : (defaultMode ?? "mangkal"),
  );
  const [weather, setWeather] = useState(null);
  const n = Number(cups);
  const valid = n >= 1 && n <= 500 && Number(bottles) <= 500;
  return (
    <Sheet onClose={onClose} label="Mulai shift">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Mulai jualan</h2>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
        <Icon name="pin" size={14} /> {locationName}
      </p>
      <div className="mt-4 space-y-4 rounded-2xl bg-white p-4 shadow-card">
        <NumberField
          label="Jumlah cup yang dibawa"
          autoFocus
          max={3}
          value={cups}
          onChange={setCups}
          hint="Hitung teliti: tidak bisa diubah setelah shift dimulai, dan penjualan dibatasi angka ini."
        />
        <NumberField
          label="Jumlah botol yang dibawa"
          placeholder="0"
          max={3}
          value={bottles}
          onChange={setBottles}
          hint="Isi 0 bila tidak bawa botol. Menu botolan tidak bisa dijual tanpa stok."
        />
        {fixedLocation ? (
          <div className="rounded-xl bg-cream p-3 text-xs font-semibold text-muted">
            Mode operasi tetap · lokasi outlet tidak dapat dipindah.
          </div>
        ) : (
          <label className="block text-xs font-semibold text-muted">
            Mode operasi
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="mt-1 block h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-base text-espresso"
            >
              <option value="tetap">Tetap</option>
              <option value="mangkal">Mangkal</option>
              <option value="keliling">Keliling</option>
            </select>
          </label>
        )}
        <div>
          <div className="mb-1.5 text-xs font-semibold text-muted">
            Cuaca <span className="font-medium">(opsional)</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {["Cerah", "Berawan", "Hujan"].map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={weather === w}
                onClick={() => setWeather(weather === w ? null : w)}
                className={`h-11 rounded-full border-2 text-[13px] font-bold ${
                  weather === w
                    ? "border-espresso bg-espresso text-cream"
                    : "border-line bg-cream text-muted"
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      </div>
      <ErrorBox>{error}</ErrorBox>
      <button
        type="button"
        disabled={!valid || busy}
        onClick={() =>
          onSubmit({
            cup_dibawa: n,
            botol_dibawa: Number(bottles),
            mode_operasi: mode,
            weather,
          })
        }
        className={primary}
      >
        {busy ? "Memulai…" : "Mulai Shift"}
      </button>
      <button type="button" onClick={onClose} className={ghost}>
        Batal
      </button>
    </Sheet>
  );
}

function StockRow({ label, dibawa, terjual, sisa }) {
  return (
    <tr className="border-t border-line">
      <th
        scope="row"
        className="py-2.5 text-left text-sm font-bold text-espresso"
      >
        {label}
      </th>
      <td className="py-2.5 text-right text-sm tabular-nums text-muted">
        {dibawa}
      </td>
      <td className="py-2.5 text-right text-sm tabular-nums text-muted">
        {terjual}
      </td>
      <td className="py-2.5 text-right text-2xl font-extrabold tabular-nums text-espresso">
        {sisa}
      </td>
    </tr>
  );
}

export function EndShiftSheet({
  shift,
  loading,
  busy,
  error,
  onSubmit,
  onClose,
  onCheckHistory,
}) {
  const [tunai, setTunai] = useState("");
  const [qris, setQris] = useState("");
  const stok = shift.stok;
  const money = (v) =>
    v === "" ? "Kosongkan bila belum dihitung." : rupiah(Number(v));
  return (
    <Sheet onClose={onClose} label="Selesai shift">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Selesai shift</h2>
      {shift.pending_void_count > 0 && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber/30 bg-amber-soft p-3 text-[13px] font-semibold leading-snug text-amber-deep"
        >
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
          <p>
            Ada {shift.pending_void_count} pengajuan pembatalan yang belum
            diputuskan admin. Kalau disetujui, omzet sistem akan berkurang, tapi
            setoran yang Anda isi tidak berubah. Isi setoran sesuai uang yang
            benar-benar diterima, lalu kabari admin.
          </p>
        </div>
      )}
      <div className="mt-3 rounded-2xl bg-white p-4 shadow-card">
        <div className="flex items-center gap-1.5 text-sm font-bold text-espresso">
          <Icon name="lock" size={15} className="text-amber-deep" /> Sisa stok
          otomatis
        </div>
        {stok ? (
          <table className="mt-2 w-full">
            <thead>
              <tr className="text-xs font-semibold text-muted">
                <th scope="col" className="pb-1.5 text-left">
                  <span className="sr-only">Jenis</span>
                </th>
                <th scope="col" className="pb-1.5 text-right">
                  Dibawa
                </th>
                <th scope="col" className="pb-1.5 text-right">
                  Terjual
                </th>
                <th scope="col" className="pb-1.5 text-right">
                  Sisa
                </th>
              </tr>
            </thead>
            <tbody>
              <StockRow
                label="Cup"
                dibawa={shift.cup_dibawa}
                terjual={stok.cup_terjual}
                sisa={stok.cup_sisa}
              />
              <StockRow
                label="Botol"
                dibawa={shift.botol_dibawa ?? 0}
                terjual={stok.botol_terjual}
                sisa={stok.botol_sisa}
              />
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-muted">Menghitung stok…</p>
        )}
        <p className="mt-2 text-xs font-medium text-muted">
          Dihitung dari transaksi yang tercatat dan tidak bisa diketik. Kalau
          beda dengan stok di gerobak, cek riwayat dulu.
        </p>
        <button
          type="button"
          onClick={onCheckHistory}
          className="mt-1 h-10 text-sm font-bold text-amber-deep underline"
        >
          Cek riwayat transaksi
        </button>
      </div>
      <div className="mt-3 space-y-4 rounded-2xl bg-white p-4 shadow-card">
        <NumberField
          label="Setoran tunai fisik (Rp, opsional)"
          value={tunai}
          onChange={setTunai}
          hint={money(tunai)}
        />
        <NumberField
          label="Mutasi QRIS aktual (Rp, opsional)"
          value={qris}
          onChange={setQris}
          hint={money(qris)}
        />
      </div>
      <p className="mt-3 rounded-xl bg-amber-soft p-3 text-sm font-semibold text-amber-deep">
        Setelah shift selesai, transaksi dikunci dan tidak bisa diubah lagi.
      </p>
      <ErrorBox>{error}</ErrorBox>
      <button
        type="button"
        disabled={!stok || loading || busy}
        onClick={() =>
          onSubmit({
            setoran_tunai_fisik: tunai === "" ? null : Number(tunai),
            mutasi_qris_aktual: qris === "" ? null : Number(qris),
          })
        }
        className={primary}
      >
        {busy ? "Menyimpan…" : "Selesaikan & Kunci Shift"}
      </button>
      <button type="button" onClick={onClose} className={ghost}>
        Kembali
      </button>
    </Sheet>
  );
}

const STATUS = {
  cocok: ["Cocok", "bg-emerald-soft text-emerald"],
  perlu_cek: ["Perlu dicek", "bg-amber-soft text-amber-deep"],
  selisih_tinggi: ["Selisih tinggi", "bg-red-soft text-red"],
  data_tidak_lengkap: ["Data tidak lengkap", "bg-sand text-muted"],
};

export function ShiftResultSheet({ result, onClose }) {
  const r = result.reconciliation;
  const [label, tone] = STATUS[r.status] ?? STATUS.data_tidak_lengkap;
  const Row = ({ k, v }) => (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-muted">{k}</span>
      <span className="font-bold tabular-nums text-espresso">{v}</span>
    </div>
  );
  return (
    <Sheet onClose={onClose} label="Shift selesai">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Shift selesai</h2>
      <div className="mt-3 flex items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${tone}`}>
          Rekonsiliasi: {label}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
          <Icon name="lock" size={13} /> Terkunci
        </span>
      </div>
      <div className="mt-3 space-y-2 rounded-2xl bg-white p-4 shadow-card">
        <Row k="Cup terjual" v={r.cup_tercatat_sistem} />
        <Row k="Sisa cup" v={result.shift.cup_sisa} />
        <Row k="Sisa botol" v={result.shift.botol_sisa} />
        <div className="my-1 border-t border-line" />
        <Row k="Tunai menurut sistem" v={rupiah(r.expected_tunai_sistem)} />
        <Row
          k="Selisih setoran tunai"
          v={
            r.selisih_tunai_idr === null
              ? "tidak diisi"
              : rupiah(r.selisih_tunai_idr)
          }
        />
        <Row k="Omzet shift" v={rupiah(result.summary.omzet)} />
      </div>
      {result.pending_void_count > 0 && (
        <p className="mt-3 rounded-xl bg-amber-soft p-3 text-[13px] font-semibold leading-snug text-amber-deep">
          Masih ada {result.pending_void_count} pengajuan pembatalan menunggu
          admin. Omzet dan selisih di atas bisa berubah setelah diputuskan.
        </p>
      )}
      <button type="button" onClick={onClose} autoFocus className={primary}>
        Selesai
      </button>
    </Sheet>
  );
}
