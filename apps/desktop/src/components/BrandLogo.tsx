interface BrandLogoProps {
  size?: number;
}

/**
 * PrintBill Pro vector brand mark — stylized printing press sheet & invoice lines
 * forming a geometric "P" with subtle CMYK accent dots.
 */
export function BrandLogo({ size = 38 }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0, display: "block" }}
      aria-label="PrintBill Pro logo"
    >
      <defs>
        <linearGradient id="pb-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4f46e5" />
          <stop offset="55%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
        <linearGradient id="pb-sheet" x1="18" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e0f2fe" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#pb-bg)" />
      {/* Subtle press roller bar */}
      <rect x="12" y="13" width="40" height="7" rx="3.5" fill="rgba(255,255,255,0.28)" />
      {/* Stylized invoice/print sheet forming P */}
      <path
        d="M20 18h19c6.075 0 11 4.925 11 11s-4.925 11-11 11H28v11a3 3 0 0 1-3 3h-5a2 2 0 0 1-2-2V20a2 2 0 0 1 2-2Z"
        fill="url(#pb-sheet)"
      />
      <rect x="28" y="25" width="10.5" height="8" rx="4" fill="#4f46e5" />
      {/* CMYK micro registration dots */}
      <circle cx="43" cy="48" r="2.6" fill="#22d3ee" />
      <circle cx="49" cy="48" r="2.6" fill="#f472b6" />
      <circle cx="46" cy="42.5" r="2.6" fill="#fbbf24" />
    </svg>
  );
}
