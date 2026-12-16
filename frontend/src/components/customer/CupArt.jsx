/** Ilustrasi es kopi susu untuk hero (gambar asli buatan sendiri, bukan aset pihak lain). */
export default function CupArt({ className = "" }) {
  return (
    <svg
      viewBox="0 0 240 300"
      className={className}
      role="img"
      aria-label="Ilustrasi es kopi susu Kopi Sewu"
    >
      <defs>
        <clipPath id="cupClip">
          <path d="M62 92h116l-14 168a10 10 0 0 1-10 9H86a10 10 0 0 1-10-9z" />
        </clipPath>
        <linearGradient id="milk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6ea" />
          <stop offset="1" stopColor="#f3dcc0" />
        </linearGradient>
        <linearGradient id="cof" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a8693f" />
          <stop offset="1" stopColor="#5a3326" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="280" rx="70" ry="9" fill="#000" opacity=".28" />
      <path
        d="M62 92h116l-14 168a10 10 0 0 1-10 9H86a10 10 0 0 1-10-9z"
        fill="rgba(255,255,255,.12)"
      />
      <g clipPath="url(#cupClip)">
        <rect x="50" y="118" width="140" height="62" fill="url(#milk)" />
        <path
          d="M50 176c20 10 30-8 50 0s30 10 50 0 30-6 40 0v14H50z"
          fill="url(#cof)"
        />
        <rect x="50" y="186" width="140" height="90" fill="url(#cof)" />
        <rect
          x="84"
          y="128"
          width="30"
          height="30"
          rx="7"
          fill="#fff"
          opacity=".35"
          transform="rotate(-12 99 143)"
        />
        <rect
          x="124"
          y="140"
          width="28"
          height="28"
          rx="7"
          fill="#fff"
          opacity=".28"
          transform="rotate(10 138 154)"
        />
        <rect
          x="96"
          y="196"
          width="30"
          height="30"
          rx="7"
          fill="#fff"
          opacity=".12"
          transform="rotate(8 111 211)"
        />
        <path d="M70 100h14l-6 160H82z" fill="#fff" opacity=".18" />
      </g>
      <path
        d="M62 92h116l-14 168a10 10 0 0 1-10 9H86a10 10 0 0 1-10-9z"
        fill="none"
        stroke="rgba(255,255,255,.45)"
        strokeWidth="2"
      />
      <rect x="90" y="190" width="60" height="48" rx="11" fill="#faf6f0" />
      <text
        x="120"
        y="212"
        textAnchor="middle"
        fontFamily="Fraunces, serif"
        fontWeight="700"
        fontSize="13"
        fill="#3e2723"
      >
        KOPI
      </text>
      <text
        x="120"
        y="228"
        textAnchor="middle"
        fontFamily="Fraunces, serif"
        fontWeight="700"
        fontSize="13"
        fill="#e67e22"
      >
        SEWU
      </text>
      <path
        d="M68 78q52-40 104 0z"
        fill="rgba(255,255,255,.28)"
        stroke="rgba(255,255,255,.5)"
        strokeWidth="2"
      />
      <rect x="54" y="74" width="132" height="20" rx="10" fill="#faf6f0" />
      <path
        d="M126 76l26-64"
        stroke="#e67e22"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M130 66l5-12M139 46l5-12"
        stroke="#fff"
        strokeOpacity=".55"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
