export function LoginTelemetryArtwork() {
  return (
    <svg
      viewBox="0 0 640 480"
      className="w-full h-full bg-[#090e1a]"
      role="img"
      aria-label="FlashCheck V2 Holographic Cryptographic QR Matrix"
    >
      <defs>
        <radialGradient id="fcGlow" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#448fff" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#5de6ff" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#090e1a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fcBeam" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#5de6ff" stopOpacity="0" />
          <stop offset="50%" stopColor="#5de6ff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#5de6ff" stopOpacity="0" />
        </linearGradient>
        <pattern id="fcGrid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#414754" strokeOpacity="0.25" strokeWidth="1" />
        </pattern>
      </defs>

      <rect width="640" height="480" fill="url(#fcGrid)" />
      <rect width="640" height="480" fill="url(#fcGlow)" />

      {/* Outer orbital rings */}
      <circle cx="320" cy="216" r="168" fill="none" stroke="#448fff" strokeOpacity="0.22" strokeDasharray="6 8" strokeWidth="1.5" />
      <circle cx="320" cy="216" r="134" fill="none" stroke="#5de6ff" strokeOpacity="0.28" strokeWidth="1" />

      {/* Central QR frame */}
      <rect x="234" y="130" width="172" height="172" rx="18" fill="#161b28" fillOpacity="0.88" stroke="#5de6ff" strokeOpacity="0.45" strokeWidth="1.5" />

      {/* Glowing corner brackets */}
      <path d="M222 152 V124 H250" fill="none" stroke="#5de6ff" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M418 152 V124 H390" fill="none" stroke="#5de6ff" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M222 280 V308 H250" fill="none" stroke="#448fff" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M418 280 V308 H390" fill="none" stroke="#448fff" strokeWidth="3.5" strokeLinecap="round" />

      {/* Stylized cryptographic QR matrix */}
      <g fill="#abc7ff">
        <rect x="256" y="152" width="38" height="38" rx="6" fill="none" stroke="#5de6ff" strokeWidth="5" />
        <rect x="268" y="164" width="14" height="14" rx="2" fill="#5de6ff" />

        <rect x="346" y="152" width="38" height="38" rx="6" fill="none" stroke="#5de6ff" strokeWidth="5" />
        <rect x="358" y="164" width="14" height="14" rx="2" fill="#5de6ff" />

        <rect x="256" y="242" width="38" height="38" rx="6" fill="none" stroke="#448fff" strokeWidth="5" />
        <rect x="268" y="254" width="14" height="14" rx="2" fill="#448fff" />

        <rect x="308" y="156" width="12" height="12" rx="2" />
        <rect x="324" y="172" width="12" height="12" rx="2" fill="#5de6ff" />
        <rect x="308" y="188" width="12" height="12" rx="2" />
        <rect x="256" y="206" width="14" height="14" rx="2" />
        <rect x="282" y="206" width="14" height="14" rx="2" fill="#5de6ff" />
        <rect x="310" y="206" width="22" height="22" rx="4" fill="#5de6ff" />
        <rect x="346" y="206" width="14" height="14" rx="2" />
        <rect x="370" y="206" width="14" height="14" rx="2" fill="#c7bfff" />
        <rect x="310" y="242" width="14" height="14" rx="2" />
        <rect x="346" y="242" width="16" height="16" rx="3" fill="#5de6ff" />
        <rect x="368" y="264" width="16" height="16" rx="3" />
        <rect x="330" y="264" width="14" height="14" rx="2" fill="#448fff" />
      </g>

      {/* Laser sweep */}
      <rect x="228" y="215" width="184" height="2.5" fill="url(#fcBeam)" />

      {/* Side telemetry nodes */}
      <g stroke="#448fff" strokeOpacity="0.4" strokeWidth="1.2">
        <line x1="120" y1="150" x2="234" y2="180" />
        <line x1="110" y1="275" x2="234" y2="252" />
        <line x1="520" y1="155" x2="406" y2="185" />
        <line x1="510" y1="278" x2="406" y2="250" />
      </g>
      <circle cx="120" cy="150" r="5" fill="#5de6ff" />
      <circle cx="110" cy="275" r="5" fill="#448fff" />
      <circle cx="520" cy="155" r="5" fill="#c7bfff" />
      <circle cx="510" cy="278" r="5" fill="#5de6ff" />

      <rect x="64" y="132" width="76" height="36" rx="8" fill="#161b28" stroke="#414754" strokeOpacity="0.6" />
      <text x="76" y="154" fill="#c1c6d6" fontFamily="monospace" fontSize="11">HMAC-256</text>

      <rect x="498" y="138" width="84" height="36" rx="8" fill="#161b28" stroke="#414754" strokeOpacity="0.6" />
      <text x="510" y="160" fill="#5de6ff" fontFamily="monospace" fontSize="11">15s ROTATE</text>
    </svg>
  );
}
