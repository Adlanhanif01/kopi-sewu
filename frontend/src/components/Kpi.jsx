import Halus from "./Halus.jsx";
import Icon from "./Icon.jsx";
import Reveal from "./Reveal.jsx";

export default function Kpi({
  label,
  value,
  hint,
  hintClass = "text-emerald",
  badge,
  children,
  icon,
  accent = false,
  reveal = true,
  revealDelay = 0,
  className = "",
}) {
  const card = (
    <div
      className={`h-full min-w-0 rounded-2xl p-4 shadow-card ${accent ? "bg-gradient-espresso text-cream" : "bg-white ring-1 ring-line/60"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={`text-xs font-semibold ${accent ? "text-espresso-muted" : "text-muted"}`}
        >
          {label}
        </p>
        {badge ??
          (icon && (
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-lg ${accent ? "bg-espresso-raised text-amber" : "bg-amber-soft text-amber-deep"}`}
            >
              <Icon name={icon} size={16} />
            </span>
          ))}
      </div>
      <p
        className={`mt-1.5 font-display text-[clamp(1.1rem,5vw,1.35rem)] leading-tight tabular-nums break-words sm:text-2xl ${accent ? "text-cream" : "text-espresso"}`}
      >
        <Halus>{value}</Halus>
      </p>
      {children}
      {hint && (
        <p
          className={`mt-1 text-[11px] font-semibold ${accent ? "text-emerald" : hintClass}`}
        >
          {hint}
        </p>
      )}
    </div>
  );

  return reveal ? (
    <Reveal delay={revealDelay} className={`min-w-0 ${className}`}>
      {card}
    </Reveal>
  ) : (
    card
  );
}
