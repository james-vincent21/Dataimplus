import { Michroma } from "next/font/google";
import { VerifiedBadge } from "./verified-badge";

const wordmark = Michroma({ subsets: ["latin"], weight: "400", display: "swap" });

const ORBIT = "M3 22a19 7 0 1 0 38 0a19 7 0 1 0 -38 0";

export function LogoSymbol({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 44 44">
      <defs>
        <radialGradient cx="38%" cy="32%" id="logo-planet">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#b9b4e6" />
        </radialGradient>
      </defs>
      <g transform="rotate(-24 22 22)">
        {/* back half of the orbit passes behind the planet */}
        <path className="logo-orbit logo-orbit-back" d="M3 22a19 7 0 0 1 38 0" />
        <circle cx="22" cy="22" fill="url(#logo-planet)" r="8.5" />
        <path className="logo-orbit" d="M41 22a19 7 0 0 1 -38 0" />
        {/* proxy node travelling the orbit */}
        <circle className="logo-satellite" r="2.6">
          <animateMotion dur="6s" path={ORBIT} repeatCount="indefinite" />
        </circle>
      </g>
    </svg>
  );
}

/** The "I" of the wordmark, drawn as a signal tower. */
function TowerI() {
  return (
    <svg aria-hidden="true" className="tower-i" viewBox="0 0 24 24">
      <path className="tower-wave tower-wave-1" d="M7.2 2.4a6 6 0 0 0 0 7.2M16.8 2.4a6 6 0 0 1 0 7.2" />
      <path className="tower-wave tower-wave-2" d="M4.2 0.4a9.5 9.5 0 0 0 0 11.2M19.8 0.4a9.5 9.5 0 0 1 0 11.2" />
      <path className="tower-mast" d="M12 6v18M12 8l-4.4 16M12 8l4.4 16M9.4 17.6h5.2M8.5 21h7" />
      <circle className="tower-top" cx="12" cy="6" r="2" />
    </svg>
  );
}

export function BrandMark() {
  return (
    <a aria-label="Dataimplus home" className="brand" href="/">
      <LogoSymbol className="brand-symbol" />
      <span aria-label="Dataimplus" className="brand-name">
        <span className={`brand-wordmark ${wordmark.className}`}>
          DATA<TowerI />M<span className="brand-plus">PLUS</span>
        </span>
        <small>Official reseller<VerifiedBadge /></small>
      </span>
    </a>
  );
}
