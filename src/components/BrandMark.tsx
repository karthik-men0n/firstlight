export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="brand-mark"
      height={size}
      viewBox="0 0 36 36"
      width={size}
    >
      <defs>
        <linearGradient id="fl-mark-gradient" x1="4" x2="32" y1="6" y2="30">
          <stop offset="0" stopColor="#d9fff2" />
          <stop offset="0.52" stopColor="#76eac9" />
          <stop offset="1" stopColor="#40a8d8" />
        </linearGradient>
      </defs>
      <path
        d="M4.5 24.5a13.5 13.5 0 0 1 27 0"
        fill="none"
        stroke="url(#fl-mark-gradient)"
        strokeLinecap="round"
        strokeWidth="2.4"
      />
      <path
        d="M9.5 24.5a8.5 8.5 0 0 1 17 0"
        fill="none"
        opacity="0.72"
        stroke="url(#fl-mark-gradient)"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <path
        d="M18 5v4M7.3 10.2l2.5 2.7M28.7 10.2l-2.5 2.7"
        fill="none"
        stroke="#b8f8e4"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
      <path
        d="M2.5 28.2h31"
        fill="none"
        stroke="#e8fff7"
        strokeLinecap="round"
        strokeWidth="2.1"
      />
      <circle cx="18" cy="24.5" fill="#eafff8" r="2.2" />
    </svg>
  );
}
