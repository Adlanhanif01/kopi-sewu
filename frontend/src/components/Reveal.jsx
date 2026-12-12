import { useEffect, useRef, useState } from "react";

/** Memunculkan konten dengan halus saat masuk layar (hormati prefers-reduced-motion lewat CSS). */
export default function Reveal({
  as: Tag = "div",
  delay = 0,
  className = "",
  children,
  repeat = false,
  initial = false,
  onShown,
}) {
  const ref = useRef(null);
  const [shown, setShown] = useState(initial);

  useEffect(() => {
    const el = ref.current;
    if (initial && !repeat) return undefined;
    if (!el || typeof IntersectionObserver === "undefined")
      return setShown(true);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          onShown?.();
          if (!repeat) io.disconnect();
        } else if (repeat) {
          setShown(false);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [repeat, initial]);

  return (
    <Tag
      ref={ref}
      style={{ "--d": `${delay}ms` }}
      className={`reveal ${shown ? "in" : ""} ${repeat ? "reveal-repeat" : ""} ${className}`}
    >
      {children}
    </Tag>
  );
}
