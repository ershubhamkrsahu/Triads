/**
 * Sculpted tabletop studio wordmark combining Fraunces letterforms with
 * warm walnut 3D extrusion, ivory porcelain highlights, and inlaid cobalt +
 * and coral O ornaments.
 */
export default function TriadWordmark() {
  return (
    <span className="triad-wordmark">
      <span className="sr-only">Triad</span>
      <svg
        className="triad-wordmark__svg"
        viewBox="0 0 430 124"
        role="presentation"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="triad-ivory-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#FFFDF7" />
            <stop offset="100%" stopColor="#F2E7D3" />
          </linearGradient>
          <filter id="triad-sun-shadow" x="-10%" y="-12%" width="124%" height="142%">
            <feDropShadow dx="0" dy="10" stdDeviation="7" floodColor="#2D2014" floodOpacity="0.34" />
          </filter>
        </defs>

        {/* Sun-cast drop shadow + solid walnut 3D extrusion */}
        <g filter="url(#triad-sun-shadow)">
          <text
            x="215"
            y="95"
            textAnchor="middle"
            className="triad-wordmark__text triad-wordmark__extrude"
            transform="translate(0, 6.5)"
          >
            TRIAD
          </text>
          <text
            x="215"
            y="95"
            textAnchor="middle"
            className="triad-wordmark__text triad-wordmark__extrude"
            transform="translate(0, 3.5)"
          >
            TRIAD
          </text>
          {/* Main warm cream-ivory sculpted letterforms */}
          <text
            x="215"
            y="95"
            textAnchor="middle"
            fill="url(#triad-ivory-fill)"
            stroke="#4E3426"
            strokeWidth="2.2"
            paintOrder="stroke fill"
            className="triad-wordmark__text"
          >
            TRIAD
          </text>
        </g>

        {/* Inlaid cobalt X jewel beside the T */}
        <g transform="translate(26, 20) rotate(-10)">
          <rect
            x="0"
            y="0"
            width="24"
            height="24"
            rx="7.5"
            fill="#2874F0"
            stroke="#4E3426"
            strokeWidth="2"
          />
          <path
            d="M7.5 7.5 16.5 16.5M16.5 7.5 7.5 16.5"
            stroke="#FFFDF7"
            strokeWidth="2.7"
            strokeLinecap="round"
          />
        </g>

        {/* Inlaid coral O ring jewel perched near the D */}
        <g transform="translate(381, 20) rotate(8)">
          <rect
            x="0"
            y="0"
            width="24"
            height="24"
            rx="12"
            fill="#F05D74"
            stroke="#4E3426"
            strokeWidth="2"
          />
          <circle
            cx="12"
            cy="12"
            r="5.2"
            fill="none"
            stroke="#FFFDF7"
            strokeWidth="2.5"
          />
        </g>
      </svg>
    </span>
  );
}
