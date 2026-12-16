import logo from "../assets/logo-kopi-sewu.png";

export default function BrandMark({ size = 44, className = "" }) {
  return (
    <img
      src={logo}
      width={size}
      height={size}
      alt="Logo Kopi Sewu"
      draggable="false"
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
