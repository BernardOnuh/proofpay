// The ProofPay mark: a receipt with a torn edge and a check, the product in one shape.
export const LogoMark = ({ size = 36 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
    <defs>
      <linearGradient id="pp-mark" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#7CF5C1" />
        <stop offset="1" stopColor="#12B76A" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill="#0E1530" />
    <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="15.25" fill="none" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="1.5" />
    <path d="M21 12h22a4 4 0 0 1 4 4v36l-5-3-5 3-5-3-5 3-5-3-5 3V16a4 4 0 0 1 4-4z" fill="url(#pp-mark)" />
    <path d="M24.5 31.5l5.5 5.5 10.5-11.5" fill="none" stroke="#0E1530" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Logo = ({ light = false, size = 36 }: { light?: boolean; size?: number }) => (
  <span className="flex items-center gap-2.5">
    <LogoMark size={size} />
    <span className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-ink"}`}>Proof<span className="text-proof">Pay</span></span>
  </span>
);
