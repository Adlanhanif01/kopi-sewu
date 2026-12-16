/* ------------------------------------------------------------------------------------------
 * chart_data dari POST /ai/chat -> bentuk seragam untuk digambar Recharts.
 *
 * Bentuk isi chart_data belum dikunci di kontrak, jadi di sini ditoleransi beberapa variasi umum:
 *
 *  A) { type, title, labels: ["Agustus","Oktober"], datasets: [{ label: "Omzet", data: [173071000, 183802000] }] }
 *  B) { type, title, data: [{ label: "Agustus", value: 173071000 }, ...] }          (name/label/x + value/y)
 *  C) { type, title, x_key: "bulan", y_keys: ["omzet"], data: [{ bulan: "Agustus", omzet: 173071000 }, ...] }
 *  D) array baris langsung: [{ bulan: "Agustus", omzet: 173071000 }, ...]
 *  E) { labels: [...], values: [...] }  atau  { x: [...], y: [...] }
 *  F) format Tim AI (aktual): { type, title, x_label, y_label, items: [{ label, value }, ...] }
 *     (`items` juga boleh bernama `points` atau `rows`)
 *
 * Hasil: { type: "bar"|"line"|"pie", title, unit, xLabel, series: [{key,label}], rows: [{name, <key>: number}] }
 * atau null bila bentuknya tidak dikenali (UI lalu cukup menampilkan teks jawaban).
 * ---------------------------------------------------------------------------------------- */

const isNum = (v) =>
  typeof v === "number"
    ? Number.isFinite(v)
    : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v));
const toNum = (v) => Number(v);
const NAME_KEYS = [
  "label",
  "name",
  "x",
  "category",
  "kategori",
  "bulan",
  "month",
  "periode",
  "period",
];
const VALUE_KEYS = [
  "value",
  "y",
  "nilai",
  "total",
  "omzet",
  "revenue",
  "revenue_idr",
];

function normType(t) {
  const s = String(t ?? "").toLowerCase();
  if (/line|garis|area|trend/.test(s)) return "line";
  if (/pie|donut|doughnut/.test(s)) return "pie";
  return "bar";
}

function fromColumns(labels, datasets) {
  const series = datasets.map((d, i) => ({
    key: `s${i}`,
    label: String(d.label ?? d.name ?? `Seri ${i + 1}`),
  }));
  const rows = labels.map((l, i) => {
    const row = { name: String(l) };
    datasets.forEach((d, j) => {
      const v = (d.data ?? d.values ?? [])[i];
      row[`s${j}`] = isNum(v) ? toNum(v) : null;
    });
    return row;
  });
  return { series, rows };
}

function fromRows(data, xKey, yKeys) {
  const first = data.find((r) => r && typeof r === "object");
  if (!first) return null;
  const keys = Object.keys(first);
  const x =
    xKey ??
    NAME_KEYS.find((k) => k in first) ??
    keys.find((k) => typeof first[k] === "string" && !isNum(first[k])) ??
    keys[0];
  let ys = yKeys?.length ? yKeys : null;
  if (!ys) {
    const v = VALUE_KEYS.find((k) => k in first && k !== x);
    ys = v
      ? [v]
      : keys.filter((k) => k !== x && data.some((r) => isNum(r?.[k])));
  }
  if (!ys.length) return null;
  const series = ys.map((k) => ({ key: k, label: k.replace(/_/g, " ") }));
  const rows = data
    .filter((r) => r && typeof r === "object")
    .map((r) => {
      const row = { name: String(r[x] ?? "") };
      ys.forEach((k) => (row[k] = isNum(r[k]) ? toNum(r[k]) : null));
      return row;
    });
  return { series, rows };
}

export function normalizeChartData(raw) {
  if (!raw || typeof raw !== "object") return null;
  const cd = Array.isArray(raw) ? { data: raw } : raw;
  let parts = null;

  const labels =
    cd.labels ?? cd.categories ?? (Array.isArray(cd.x) ? cd.x : null);
  const datasets = Array.isArray(cd.datasets)
    ? cd.datasets
    : Array.isArray(cd.series) &&
        cd.series.every((s) => s && Array.isArray(s.data ?? s.values))
      ? cd.series
      : null;
  const flat = cd.values ?? (Array.isArray(cd.y) ? cd.y : null);

  if (Array.isArray(labels) && datasets) parts = fromColumns(labels, datasets);
  else if (Array.isArray(labels) && Array.isArray(flat))
    parts = fromColumns(labels, [
      { label: cd.y_label ?? cd.unit ?? "Nilai", data: flat },
    ]);
  else {
    const list = [cd.data, cd.items, cd.points, cd.rows].find(Array.isArray);
    if (list)
      parts = fromRows(
        list,
        cd.x_key ?? cd.x_field,
        cd.y_keys ?? (cd.y_key ? [cd.y_key] : undefined),
      );
  }
  // y_label (mis. "Omzet (Rp)") dipakai sebagai nama seri bila seri hanya satu dan namanya generik.
  if (
    parts &&
    typeof cd.y_label === "string" &&
    parts.series.length === 1 &&
    /^(value|y|nilai)$/i.test(parts.series[0].label)
  )
    parts.series[0].label = cd.y_label;

  if (!parts || !parts.rows.length) return null;
  if (!parts.rows.some((r) => parts.series.some((s) => r[s.key] != null)))
    return null;

  return {
    type: normType(cd.type ?? cd.chart_type),
    title: typeof cd.title === "string" ? cd.title : "",
    unit: typeof cd.unit === "string" ? cd.unit : "",
    source: typeof cd.source === "string" ? cd.source : "",
    // `unit` eksplisit ("Rp", "cup", "%") menentukan format. Tanpa unit: heuristik dari judul/nama seri.
    isRupiah:
      typeof cd.unit === "string" && cd.unit.trim()
        ? /^(rp|rupiah|idr)$/i.test(cd.unit.trim())
        : /\brp\b|rupiah|idr|omzet|revenue|pemasukan|untung|profit/i.test(
            `${cd.title ?? ""} ${cd.y_label ?? ""} ${parts.series.map((s) => s.label).join(" ")}`,
          ),
    ...parts,
  };
}
