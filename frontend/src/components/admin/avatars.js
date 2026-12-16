// Gaya lencana/avatar bersama (kartu armada, Kelola gerobak, Akun staf) agar satu bahasa visual.

// Lencana unit: outlet tetap = cokelat espresso, gerobak = gradien amber.
export const badgeStyle = (mode) => ({
  backgroundImage:
    mode === "tetap"
      ? "linear-gradient(135deg, #8d5a43, #3e2723)"
      : "linear-gradient(135deg, #f5a042, #c2570c)",
});

// Warna avatar diambil dari nama, jadi tiap staf punya "wajah" yang konsisten.
const AVATARS = [
  ["#f5a042", "#c2570c"],
  ["#8d5a43", "#3e2723"],
  ["#2fb36a", "#14793f"],
  ["#d9822b", "#7a3a10"],
  ["#a1664a", "#4a2f29"],
];
export const avatarOf = (name = "") => {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const [a, b] = AVATARS[h % AVATARS.length];
  return { backgroundImage: `linear-gradient(135deg, ${a}, ${b})` };
};
export const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";
