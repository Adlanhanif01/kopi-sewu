import L from "leaflet";

export const cartLabel = (cartId) =>
  cartId === "CRT-00" ? "OUT" : `G${cartId.replace("CRT-", "")}`;

export function createCartMapIcon(label, isActive, isSelected = false) {
  const bgColor = isActive ? (isSelected ? "#E67E22" : "#3E2723") : "#9CA3AF";
  const fg = isSelected && isActive ? "#2C1E16" : "#FFFFFF";
  const ringStyle = isSelected
    ? "box-shadow: 0 0 0 5px rgba(230, 126, 34, 0.32), 0 8px 16px rgba(0,0,0,0.25); transform: scale(1.12);"
    : "box-shadow: 0 4px 12px rgba(0,0,0,0.2);";
  const statusDot = isActive
    ? '<span style="position:absolute;top:-2px;right:-2px;width:10px;height:10px;background:#27AE60;border:2px solid #fff;border-radius:9999px;"></span>'
    : "";

  return L.divIcon({
    className: "kopi-sewu-marker",
    html: `<div style="position:relative;width:42px;height:42px;border-radius:14px;background:${bgColor};color:${fg};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;border:2.5px solid #fff;transition:all .2s ease;${ringStyle}">${label}${statusDot}</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}
