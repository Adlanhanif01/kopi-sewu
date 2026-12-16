import logo from "../assets/logo-kopi-sewu.png";

export default function Logo({ size = 56 }) {
  return (
    <img
      src={logo}
      width={size}
      height={size}
      alt="Logo Kopi Sewu"
      draggable="false"
      className="object-contain"
    />
  );
}
