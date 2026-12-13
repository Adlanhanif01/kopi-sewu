import Reveal from "./Reveal.jsx";

export default function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
  reveal = true,
  revealDelay = 0,
}) {
  const card = (
    <section
      className={`min-w-0 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line/60 sm:p-5 ${className}`}
    >
      {(title || action) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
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
