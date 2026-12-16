import Halus from "../Halus.jsx";
import { useMemo, useState } from "react";
import Icon from "../Icon.jsx";
import { Sheet } from "./Overlays.jsx";
import {
  geserTanggal,
  getDayTransactions,
  tanggalLabel,
  requestVoid,
  requestEdit,
  useRemote,
} from "../../lib/staffData.js";
import { rupiah } from "../../lib/format.js";

/* ───────────────────────────── bagian kecil ───────────────────────────── */

function Notice({ tone, icon, children }) {
  const cls = {
    green: "border-emerald/30 bg-emerald-soft text-emerald",
    red: "border-red/25 bg-red-soft text-red",
    muted: "border-line bg-sand text-muted",
  }[tone];
  return (
    <div
      role="status"
      className={`flex items-start gap-2.5 rounded-2xl border p-3 text-[13px] font-semibold leading-snug ${cls}`}
    >
      <Icon name={icon} size={16} className="mt-0.5 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

function LockBanner({ data, isToday }) {
  if (!isToday)
    return (
      <Notice tone="muted" icon="lock">
        Riwayat tanggal lampau hanya bisa dilihat, tidak bisa diubah.
      </Notice>
    );
  if (data.closing.is_closed)
    return (
      <Notice tone="red" icon="lock">
        Sudah lewat jam closing ({data.closing.closing_time}). Riwayat hari ini
        dikunci.
      </Notice>
    );
  if (!data.shifts.some((s) => s.status === "aktif"))
    return (
      <Notice tone="muted" icon="lock">
        Tidak ada shift yang berjalan. Transaksi shift yang sudah selesai
        dikunci.
      </Notice>
    );
  return (
    <Notice tone="green" icon="check">
      Transaksi tidak bisa diubah atau dihapus langsung. Kalau salah input,
      ajukan perubahan atau pembatalan ke admin sebelum jam{" "}
      {data.closing.closing_time}.
    </Notice>
  );
}

function Stat({ label, value, sub, icon, strong = false, className = "" }) {
  return (
    <div
      className={`min-w-0 rounded-2xl p-3.5 ${
        strong ? "bg-gradient-espresso text-cream" : "bg-cream text-espresso"
      } ${className}`}
    >
      <div
        className={`flex items-center gap-1.5 text-[11px] font-semibold ${strong ? "text-espresso-muted" : "text-muted"}`}
      >
        {icon && <Icon name={icon} size={13} />} {label}
      </div>
      <div
        className={`mt-1 truncate font-extrabold tabular-nums ${strong ? "text-2xl" : "text-lg"}`}
      >
        <Halus>{value}</Halus>
      </div>
      {sub && (
        <div
          className={`truncate text-[11px] font-medium ${strong ? "text-espresso-muted" : "text-muted"}`}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

const jam = (ts) => (ts ? String(ts).slice(11, 16) : "");

function ShiftHeader({ shift, summary }) {
  const aktif = shift.status === "aktif";
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line bg-sand/60 px-3.5 py-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            aktif ? "bg-emerald-soft text-emerald" : "bg-white text-muted"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${aktif ? "bg-emerald" : "bg-muted/50"}`}
          />
          {aktif ? "Berjalan" : "Selesai"}
        </span>
        <span className="text-[13px] font-bold text-espresso">
          Shift {jam(shift.start_time)}
          {shift.end_time ? ` – ${jam(shift.end_time)}` : ""}
        </span>
        {shift.mode_operasi && (
          <span className="text-[11px] font-medium capitalize text-muted">
            · {shift.mode_operasi}
          </span>
        )}
      </div>
      <div className="text-[12px] font-semibold text-muted">
        {summary.transaction_count} transaksi ·{" "}
        <span className="font-extrabold tabular-nums text-espresso">
          {rupiah(summary.omzet)}
        </span>
      </div>
    </div>
  );
}

function RowAction({ r, onVoid, onEdit }) {
  if (r.pending_request)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-bold text-amber-deep">
        <Icon name="clock" size={12} />
        {r.pending_request === "edit"
          ? "Perubahan menunggu admin"
          : "Pembatalan menunggu admin"}
      </span>
    );
  if (r.editable)
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onEdit(r)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12px] font-bold text-espresso transition-colors hover:border-amber hover:bg-amber-soft focus-visible:outline-2 focus-visible:outline-amber"
        >
          <Icon name="edit" size={13} /> Ajukan ubah
        </button>
        <button
          type="button"
          onClick={() => onVoid(r)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red/25 bg-red-soft px-3 text-[12px] font-bold text-red transition-colors hover:bg-red hover:text-white focus-visible:outline-2 focus-visible:outline-amber"
        >
          Batalkan
        </button>
      </div>
    );
  return (
    <span
      title={r.lock_message}
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted"
    >
      <Icon name="lock" size={13} /> Dikunci
    </span>
  );
}

const COLS = "sm:grid-cols-[3.25rem_minmax(0,1fr)_4.5rem_6.5rem_15rem]";

function TxRow({ r, onVoid, onEdit }) {
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3.5 py-2.5 sm:gap-y-0 ${COLS}`}
    >
      <span className="hidden text-[13px] font-bold tabular-nums text-muted sm:block">
        {r.time}
      </span>
      <div className="min-w-0">
        <div className="truncate text-[14px] font-bold text-espresso">
          {r.qty}× {r.menu_name}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-muted sm:hidden">
          <span className="tabular-nums">{r.time} WIB</span>
          <span className="rounded-full bg-sand px-2 py-0.5 font-bold text-espresso">
            {r.payment_method}
          </span>
          {r.order_type === "bulk_order" && (
            <span className="rounded-full bg-amber-soft px-2 py-0.5 font-bold text-amber-deep">
              Bulk
            </span>
          )}
        </div>
      </div>
      <span className="hidden items-center gap-1 sm:flex">
        <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-bold text-espresso">
          {r.payment_method}
        </span>
        {r.order_type === "bulk_order" && (
          <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-bold text-amber-deep">
            Bulk
          </span>
        )}
      </span>
      <div className="text-right text-[15px] font-extrabold tabular-nums text-espresso">
        {rupiah(r.total_price)}
      </div>
      <div className="col-span-2 flex justify-end sm:col-span-1">
        <RowAction r={r} onVoid={onVoid} onEdit={onEdit} />
      </div>
    </li>
  );
}

function ListHead() {
  return (
    <div
      className={`hidden gap-x-3 border-b border-line px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide text-muted sm:grid ${COLS}`}
    >
      <span>Jam</span>
      <span>Menu</span>
      <span>Bayar</span>
      <span className="text-right">Total</span>
      <span className="text-right">Aksi</span>
    </div>
  );
}

function ErrorState({ message, onRetry, busy }) {
  return (
    <div
      role="alert"
      className="mt-4 rounded-2xl border border-red/20 bg-red-soft px-4 py-6 text-center"
    >
      <span className="mx-auto grid size-11 place-items-center rounded-full bg-white text-red shadow-card">
        <Icon name="alert" size={22} />
      </span>
      <p className="mt-3 text-base font-bold text-espresso">
        Riwayat belum bisa dimuat
      </p>
      <p className="mx-auto mt-1 max-w-sm text-sm font-medium text-red">
        {message}
      </p>
      <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
        Data penjualan Anda aman. Periksa sinyal lalu coba lagi. Bila masih
        gagal, hubungi admin.
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={busy}
        className="bg-gradient-amber mt-4 inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-cta active:scale-[.98] disabled:opacity-60"
      >
        <Icon name="refresh" size={16} /> {busy ? "Memuat…" : "Coba lagi"}
      </button>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mt-4 animate-pulse space-y-3" aria-busy="true">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`h-[76px] rounded-2xl bg-sand ${i === 0 ? "col-span-2 lg:col-span-1" : ""}`}
          />
        ))}
      </div>
      <div className="h-40 rounded-2xl bg-sand" />
    </div>
  );
}

/* ───────────────────────────── pengajuan void ───────────────────────────── */

function VoidSheet({ row, onClose, onSent, notify }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await requestVoid(row.transaction_id, reason);
      notify("success", "Pengajuan terkirim ke admin.");
      onSent();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose} label="Ajukan pembatalan">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Ajukan pembatalan</h2>
      <div className="mt-3 rounded-2xl bg-white p-3.5 shadow-card">
        <p className="text-sm font-bold text-espresso">
          {row.qty}× {row.menu_name}
        </p>
        <p className="mt-0.5 text-xs font-medium text-muted">
          {row.time} WIB · {row.payment_method} ·{" "}
          <span className="font-bold text-espresso">
            {rupiah(row.total_price)}
          </span>
        </p>
      </div>
      <p className="mt-2 text-xs text-muted">
        Transaksi tetap dihitung sampai admin menyetujui. Salah input? Setelah
        disetujui, catat ulang yang benar.
      </p>
      <label className="mt-3 block text-xs font-semibold text-muted">
        Alasan
        <textarea
          value={reason}
          maxLength={200}
          rows={3}
          placeholder="Contoh: salah pilih menu, pelanggan batal"
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block w-full resize-none rounded-xl border-2 border-line bg-white p-3 text-base text-espresso outline-none focus:border-amber"
        />
        <span className="mt-1 block text-right text-[11px] tabular-nums">
          {reason.trim().length < 5
            ? `Minimal 5 huruf (${reason.trim().length}/5)`
            : `${reason.length}/200`}
        </span>
      </label>
      {error && (
        <p
          role="alert"
          className="mt-2 rounded-xl bg-red-soft p-3 text-sm font-semibold text-red"
        >
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy || reason.trim().length < 5}
        onClick={send}
        className="bg-gradient-amber mt-3 h-14 w-full rounded-xl text-base font-bold text-white shadow-cta disabled:opacity-50 disabled:shadow-none"
      >
        {busy ? "Mengirim…" : "Kirim ke admin"}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="mt-2 h-12 w-full text-sm font-bold text-muted"
      >
        Kembali
      </button>
    </Sheet>
  );
}

function EditSheet({ row, menu, onClose, onSent, notify }) {
  const [menuId, setMenuId] = useState(row.menu_id);
  const [qty, setQty] = useState(row.qty);
  const [payment, setPayment] = useState(row.payment_method);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const options = menu.filter(
    (m) => m.is_available !== false || m.menu_id === row.menu_id,
  );
  const chosen = menu.find((m) => m.menu_id === menuId);
  // Menu tidak diganti -> harga lama dipertahankan (sama seperti perhitungan server).
  const unit = menuId === row.menu_id ? row.unit_price : (chosen?.price ?? 0);
  const changed =
    menuId !== row.menu_id || qty !== row.qty || payment !== row.payment_method;
  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await requestEdit(row.transaction_id, {
        reason,
        ...(menuId !== row.menu_id ? { menu_id: menuId } : {}),
        ...(qty !== row.qty ? { qty } : {}),
        ...(payment !== row.payment_method ? { payment_method: payment } : {}),
      });
      notify("success", "Pengajuan perubahan terkirim ke admin.");
      onSent();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose} label="Ajukan perubahan">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
      <h2 className="text-2xl text-espresso">Ajukan perubahan</h2>
      <p className="mt-1 text-xs text-muted">
        Transaksi lama tetap berlaku sampai admin menyetujui. Perubahan yang
        disetujui dicatat di log audit.
      </p>
      <div className="mt-3 space-y-3 rounded-2xl bg-white p-3.5 shadow-card">
        <label className="block text-xs font-semibold text-muted">
          Menu
          <select
            value={menuId}
            onChange={(e) => setMenuId(e.target.value)}
            className="mt-1 h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-base font-bold text-espresso outline-none focus:border-amber"
          >
            {options.map((m) => (
              <option key={m.menu_id} value={m.menu_id}>
                {m.menu_name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <div className="text-xs font-semibold text-muted">Jumlah</div>
          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              aria-label="Kurangi"
              disabled={qty <= 1}
              onClick={() => setQty(qty - 1)}
              className="grid size-12 place-items-center rounded-xl bg-sand text-espresso active:scale-95 disabled:opacity-40"
            >
              <Icon name="minus" size={18} strokeWidth={2.4} />
            </button>
            <span className="w-14 text-center text-xl font-extrabold tabular-nums text-espresso">
              {qty}
            </span>
            <button
              type="button"
              aria-label="Tambah"
              disabled={qty >= 100}
              onClick={() => setQty(qty + 1)}
              className="grid size-12 place-items-center rounded-xl bg-amber text-white active:scale-95 disabled:opacity-40"
            >
              <Icon name="plus" size={18} strokeWidth={2.4} />
            </button>
            <span className="ml-auto text-right text-sm font-extrabold tabular-nums text-espresso">
              {rupiah(qty * unit)}
              <span className="block text-[11px] font-medium text-muted">
                semula {rupiah(row.total_price)}
              </span>
            </span>
          </div>
        </div>
        <div>
          <div className="text-xs font-semibold text-muted">Pembayaran</div>
          <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup">
            {["Tunai", "QRIS"].map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={payment === p}
                onClick={() => setPayment(p)}
                className={`h-11 rounded-xl border-2 text-sm font-bold ${
                  payment === p
                    ? "border-amber bg-amber-soft text-amber-deep"
                    : "border-line bg-white text-muted"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>
      <label className="mt-3 block text-xs font-semibold text-muted">
        Alasan
        <textarea
          value={reason}
          maxLength={200}
          rows={2}
          placeholder="Contoh: salah pilih menu"
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block w-full resize-none rounded-xl border-2 border-line bg-white p-3 text-base text-espresso outline-none focus:border-amber"
        />
      </label>
      {error && (
        <p
          role="alert"
          className="mt-2 rounded-xl bg-red-soft p-3 text-sm font-semibold text-red"
        >
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy || !changed || reason.trim().length < 5}
        onClick={send}
        className="bg-gradient-amber mt-3 h-14 w-full rounded-xl text-base font-bold text-white shadow-cta disabled:opacity-50 disabled:shadow-none"
      >
        {busy
          ? "Mengirim…"
          : !changed
            ? "Belum ada yang diubah"
            : "Kirim ke admin"}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="mt-2 h-12 w-full text-sm font-bold text-muted"
      >
        Kembali
      </button>
    </Sheet>
  );
}

/* ───────────────────────────── panel utama ───────────────────────────── */

/** Riwayat transaksi per hari. `today` = tanggal hari ini (WIB) dari server. */
export default function HistoryPanel({ today, menu = [], notify, onChanged }) {
  const [date, setDate] = useState(today);
  const [voiding, setVoiding] = useState(null);
  const [editing, setEditing] = useState(null);
  const res = useRemote(() => getDayTransactions(date), [date], {
    key: `tx:${date}`,
  });
  const data = res.data;
  const isToday = date === today;
  const ready = data && data.date === date;

  const done = () => {
    setVoiding(null);
    setEditing(null);
    res.reload();
    onChanged();
  };

  // Kelompokkan transaksi per shift (shift terbaru di atas). Data server sudah urut waktu menurun.
  const groups = useMemo(() => {
    if (!ready) return [];
    const byShift = new Map();
    for (const r of data.rows) {
      if (!byShift.has(r.shift_id)) byShift.set(r.shift_id, []);
      byShift.get(r.shift_id).push(r);
    }
    return [...data.shifts]
      .sort((a, b) => String(b.start_time).localeCompare(String(a.start_time)))
      .map((s) => ({ shift: s, rows: byShift.get(s.shift_id) ?? [] }))
      .filter((g) => g.rows.length > 0 || g.shift.status === "aktif");
  }, [ready, data]);

  const pickDate = (v) => {
    if (v && v <= today) setDate(v);
  };

  return (
    <section className="rounded-2xl bg-white p-3 shadow-card xs:p-3.5 sm:p-5">
      {/* navigasi tanggal */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Hari sebelumnya"
          onClick={() => setDate(geserTanggal(date, -1))}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-sand text-espresso transition active:scale-95 hover:bg-amber-soft"
        >
          <Icon name="chevronDown" size={18} className="rotate-90" />
        </button>

        <label className="relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center rounded-xl px-2 py-1 text-center transition-colors hover:bg-cream">
          <span className="flex max-w-full items-center gap-1.5 truncate text-sm font-bold text-espresso sm:text-base">
            <Icon name="calendar" size={15} className="shrink-0 text-amber" />
            <span className="truncate">{tanggalLabel(date)}</span>
          </span>
          <span className="text-[11px] font-semibold text-muted">
            {isToday
              ? "Hari ini · ketuk untuk pilih tanggal"
              : "Ketuk untuk pilih tanggal"}
          </span>
          <input
            type="date"
            aria-label="Pilih tanggal riwayat"
            value={date}
            max={today}
            onChange={(e) => pickDate(e.target.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>

        {!isToday && (
          <button
            type="button"
            onClick={() => setDate(today)}
            className="hidden h-11 shrink-0 rounded-xl border border-amber/30 bg-amber-soft px-3 text-[13px] font-bold text-amber-deep sm:block"
          >
            Hari ini
          </button>
        )}
        <button
          type="button"
          aria-label="Hari berikutnya"
          disabled={isToday}
          onClick={() => setDate(geserTanggal(date, 1))}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-sand text-espresso transition active:scale-95 hover:bg-amber-soft disabled:opacity-30 disabled:hover:bg-sand"
        >
          <Icon name="chevronDown" size={18} className="-rotate-90" />
        </button>
      </div>
      {!isToday && (
        <button
          type="button"
          onClick={() => setDate(today)}
          className="mt-2 h-10 w-full rounded-xl border border-amber/30 bg-amber-soft text-[13px] font-bold text-amber-deep sm:hidden"
        >
          Kembali ke hari ini
        </button>
      )}

      {res.error && !ready && (
        <ErrorState
          message={res.error}
          onRetry={res.reload}
          busy={res.loading}
        />
      )}
      {!ready && !res.error && <Skeleton />}

      {ready && (
        <div className="mt-3 space-y-3">
          <LockBanner data={data} isToday={isToday} />

          {/* ringkasan: omzet sebagai sorotan, sisanya angka pendukung */}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            <Stat
              strong
              icon="wallet"
              label="Omzet"
              value={rupiah(data.summary.omzet)}
              className="col-span-2 lg:col-span-1"
            />
            <Stat
              icon="receipt"
              label="Transaksi"
              value={data.summary.transaction_count}
            />
            <Stat
              icon="coffee"
              label="Terjual"
              value={`${data.summary.cups} cup`}
              sub={
                data.summary.bottles ? `${data.summary.bottles} botol` : null
              }
            />
            <Stat
              icon="banknote"
              label="Tunai"
              value={rupiah(data.summary.tunai)}
            />
            <Stat icon="qr" label="QRIS" value={rupiah(data.summary.qris)} />
          </div>

          {data.rows.length === 0 ? (
            <div className="rounded-2xl bg-cream px-4 py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-white text-muted shadow-card">
                <Icon name="receipt" size={22} />
              </span>
              <p className="mt-3 text-sm font-bold text-espresso">
                Belum ada transaksi
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {isToday
                  ? "Transaksi yang Anda catat hari ini akan muncul di sini."
                  : "Tidak ada penjualan tercatat pada tanggal ini."}
              </p>
            </div>
          ) : (
            groups.map(({ shift, rows }) => (
              <div
                key={shift.shift_id}
                className="overflow-hidden rounded-2xl border border-line"
              >
                <ShiftHeader shift={shift} summary={shift.summary} />
                {rows.length ? (
                  <>
                    <ListHead />
                    <ul className="divide-y divide-line">
                      {rows.map((r) => (
                        <TxRow
                          key={r.transaction_id}
                          r={r}
                          onVoid={setVoiding}
                          onEdit={setEditing}
                        />
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="px-3.5 py-5 text-center text-xs text-muted">
                    Belum ada transaksi pada shift ini.
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {editing && (
        <EditSheet
          row={editing}
          menu={menu}
          notify={notify}
          onClose={() => setEditing(null)}
          onSent={done}
        />
      )}
      {voiding && (
        <VoidSheet
          row={voiding}
          notify={notify}
          onClose={() => setVoiding(null)}
          onSent={done}
        />
      )}
    </section>
  );
}
