import Icon from "./Icon.jsx";
import Reveal from "./Reveal.jsx";

export default function Card({
  title,
  subtitle,
  icon,
  action,
  children,
  className = "",
  reveal = true,
  revealDelay = 0,
}) {
  const card = (
    <section
      className={`min-w-0 bg-white p-4 shadow-card ring-1 ring-line/60 sm:p-5 ${icon ? "rounded-3xl" : "rounded-2xl"} ${className}`}
    >
      {(title || action) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-amber-soft text-amber-deep"
              >
                <Icon name={icon} size={17} />
              </span>
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="text-lg leading-snug text-espresso sm:text-xl">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
              )}
            </div>
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );

  return reveal ? (
    <Reveal delay={revealDelay} className="min-w-0">
      {card}
    </Reveal>
  ) : (
    card
  );
}
