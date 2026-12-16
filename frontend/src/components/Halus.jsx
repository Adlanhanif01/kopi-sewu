import { useLayoutEffect, useRef } from "react";

/** Memudarkan-masuk isi HANYA saat teksnya berubah (bukan saat pertama tampil). */
export default function Halus({ children }) {
  const ref = useRef(null);
  const last = useRef(null);
  useLayoutEffect(() => {
    const text = ref.current.textContent;
    const changed = last.current !== null && last.current !== text;
    last.current = text;
    if (
      !changed ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    ref.current.animate?.([{ opacity: 0.15 }, { opacity: 1 }], {
      duration: 500,
      easing: "ease-out",
    });
  });
  return <span ref={ref}>{children}</span>;
}
