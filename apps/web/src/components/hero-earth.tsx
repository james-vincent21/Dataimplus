// Photographic earth with orbit rings, network routes and satellites (ported from BytNext's hero).
const ROUTE = "M500 30 C510 160 630 230 675 400 S695 520 600 600 S530 825 510 975 C370 900 210 690 80 500 C190 335 370 180 500 30Z";

function SatelliteIcon() {
  return (
    <svg fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24">
      <path d="m3.7 10.3 3-3 3 3-3 3zM13.7 20.3l3-3 3 3-3 3z" transform="translate(0 -3.5)" />
      <path d="m9.5 10 4.5 4.5M7 13.8l3.2 3.2M15.5 6.8l1.7-1.7M17.5 9.2l1.7-1.7" />
      <rect height="5" rx="1" transform="rotate(45 12 12)" width="5" x="9.5" y="9.5" />
      <path d="M16 15a3 3 0 0 0 3-3M16 18a6 6 0 0 0 6-6" />
    </svg>
  );
}

export function HeroEarth() {
  return (
    <>
      <div aria-hidden="true" className="hero-earth" />
      <div aria-hidden="true" className="earth-orbit">
        <div className="orbit-ring orbit-ring-outer" />
        <div className="orbit-ring orbit-ring-inner" />
        <svg className="network-lines" preserveAspectRatio="none" viewBox="0 0 1000 1000">
          <path className="network-route" d={ROUTE} />
          <path className="network-flow" d={ROUTE} />
          <path className="network-flow network-flow-two" d={ROUTE} />
        </svg>
        {["satellite-track-one", "satellite-track-two", "satellite-track-three"].map((track) => (
          <div className={`satellite-track ${track}`} key={track}>
            <span className="satellite-mark"><SatelliteIcon /></span>
          </div>
        ))}
      </div>
    </>
  );
}
