import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { normalizeChartData } from "../../lib/aiChart.js";
import { num, ringkas, rupiah } from "../../lib/format.js";

const COLORS = ["#e67e22", "#3e2723", "#27ae60", "#a85a0b", "#7a6a60"];
const AXIS = { fontSize: 11, fill: "#7a6a60" };

function Tip({ active, payload, label, fmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg bg-espresso px-2.5 py-1.5 text-[11px] font-semibold text-cream shadow-float">
      {label != null && label !== "" && (
        <p className="mb-0.5 opacity-80">{label}</p>
      )}
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2 rounded-full"
            style={{ background: p.color ?? p.payload?.fill }}
          />
          {payload.length > 1 || p.name !== "value" ? `${p.name}: ` : ""}
          {fmt(p.value)}
        </p>
      ))}
    </div>
  );
}

const short = (t, n = 18) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** Grafik dari `chart_data` jawaban AI. Bila bentuk data tidak dikenali, tidak menampilkan apa pun. */
export default function AiChart({ chartData }) {
  const c = useMemo(() => normalizeChartData(chartData), [chartData]);
  if (!c) return null;

  const fmt = c.isRupiah ? (v) => rupiah(v) : (v) => num(v);
  const axisFmt = c.isRupiah ? (v) => ringkas(v) : (v) => num(v);
  const multi = c.series.length > 1;
  // Label panjang / banyak kategori: batang horizontal supaya semua nama terbaca (tidak dilewati Recharts).
  const longest = Math.max(...c.rows.map((r) => r.name.length));
  const horizontal = c.type === "bar" && (c.rows.length > 4 || longest > 9);
  const height = horizontal
    ? Math.min(420, 56 + c.rows.length * (multi ? 44 : 34))
    : 208;
  const summary = c.rows
    .map(
      (r) =>
        `${r.name}: ${c.series.map((s) => (r[s.key] == null ? "-" : fmt(r[s.key]))).join(", ")}`,
    )
    .join("; ");

  return (
    <figure
      className="mt-2 rounded-2xl bg-white p-3 ring-1 ring-line"
      aria-label={c.title || "Grafik"}
    >
      {c.title && (
        <figcaption className="mb-2 px-1 text-xs font-bold text-espresso">
          {c.title}
        </figcaption>
      )}
      <div
        className="w-full"
        style={{ height }}
        role="img"
        aria-label={`${c.title || "Grafik"}. ${summary}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          {c.type === "pie" ? (
            <PieChart>
              <Pie
                data={c.rows}
                dataKey={c.series[0].key}
                nameKey="name"
                innerRadius="45%"
                outerRadius="80%"
                paddingAngle={2}
              >
                {c.rows.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<Tip fmt={fmt} />} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          ) : c.type === "line" ? (
            <LineChart
              data={c.rows}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid stroke="#eadfce" vertical={false} />
              <XAxis
                dataKey="name"
                tick={AXIS}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={axisFmt}
              />
              <Tooltip content={<Tip fmt={fmt} />} />
              {multi && (
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              )}
              {c.series.map((s, i) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={COLORS[i % COLORS.length]}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls
                />
              ))}
            </LineChart>
          ) : horizontal ? (
            <BarChart
              layout="vertical"
              data={c.rows}
              margin={{ top: 4, right: 16, bottom: 0, left: 0 }}
            >
              <CartesianGrid stroke="#eadfce" horizontal={false} />
              <XAxis
                type="number"
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                tickFormatter={axisFmt}
              />
              <YAxis
                type="category"
                dataKey="name"
                interval={0}
                width={104}
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => short(String(v))}
              />
              <Tooltip
                content={<Tip fmt={fmt} />}
                cursor={{ fill: "rgba(230,126,34,0.08)" }}
              />
              {multi && (
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              )}
              {c.series.map((s, i) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  radius={[0, 6, 6, 0]}
                  maxBarSize={22}
                  fill={COLORS[i % COLORS.length]}
                />
              ))}
            </BarChart>
          ) : (
            <BarChart
              data={c.rows}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid stroke="#eadfce" vertical={false} />
              <XAxis
                dataKey="name"
                interval={0}
                tick={AXIS}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={axisFmt}
              />
              <Tooltip
                content={<Tip fmt={fmt} />}
                cursor={{ fill: "rgba(230,126,34,0.08)" }}
              />
              {multi && (
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              )}
              {c.series.map((s, i) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={56}
                  fill={COLORS[i % COLORS.length]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      {c.source && (
        <p className="mt-1.5 px-1 text-[10.5px] leading-snug text-muted">
          Sumber grafik: {c.source}
        </p>
      )}
    </figure>
  );
}
