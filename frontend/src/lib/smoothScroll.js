export function smoothScrollTo(e, targetId, offset = 76) {
  if (e) e.preventDefault();

  const targetElement = document.getElementById(targetId);
  if (!targetElement) return;

  const startPosition = window.scrollY;
  const targetPosition =
    targetElement.getBoundingClientRect().top + startPosition - offset;
  const distance = targetPosition - startPosition;
  const duration = 750; // Durasi animasi (ms), ubah sesuai selera
  let startTime = null;

  // Kurva easeInOutCubic: pelan di awal, cepat di tengah, melambat lembut di akhir
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // Scroll-snap dimatikan sementara agar tidak menarik balik animasi ini
  const root = document.documentElement;
  root.style.scrollSnapType = "none";

  function step(currentTime) {
    if (startTime === null) startTime = currentTime;
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);

    window.scrollTo(0, startPosition + distance * easeInOutCubic(progress));

    if (elapsed < duration) {
      requestAnimationFrame(step);
    } else {
      root.style.scrollSnapType = "";
    }
  }

  requestAnimationFrame(step);
  window.history.pushState(null, "", `#${targetId}`);
}
