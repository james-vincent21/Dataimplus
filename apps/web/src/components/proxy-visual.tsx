/* eslint-disable @next/next/no-img-element */
import { ArrowRightIcon } from "./icons";

// Scene is 610×500px; the flow overlay uses the same coordinates.
const SOURCE_TO_RESELLER = "M120 150 C120 214 196 204 196 268";
const RESELLER_TO_DEVICE = "M302 318 C346 318 338 280 378 280";

const rotatingIps = ["185.199.110.24", "102.65.17.83", "45.142.212.61", "198.51.100.24"];

export function ProxyVisual() {
  return (
    <div
      aria-label="Animation: residential proxy IPs flow from DataImpulse, through ipdokan, to your device"
      className="proxy-scene"
      role="img"
    >
      <div className="proxy-scene-heading"><span className="pulse-dot" /> PROXY SUPPLY CHAIN <span className="network-status">LIVE</span></div>

      <div aria-hidden="true" className="scene-lights">
        <span className="light-beam" />
        <span className="card-light light-source" />
        <span className="card-light light-reseller" />
        <span className="card-light light-device" />
        <span className="card-light light-pool" />
      </div>

      <svg aria-hidden="true" className="flow-map" viewBox="0 0 610 500">
        <defs>
          <linearGradient id="flow-source" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#8a6dff" />
            <stop offset="100%" stopColor="#4bdfea" />
          </linearGradient>
          <linearGradient id="flow-device" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#4bdfea" />
            <stop offset="100%" stopColor="#FF9808" />
          </linearGradient>
        </defs>

        <path className="flow-track" d={SOURCE_TO_RESELLER} stroke="url(#flow-source)" />
        <path className="flow-stream" d={SOURCE_TO_RESELLER} stroke="url(#flow-source)" />
        <path className="flow-track" d={RESELLER_TO_DEVICE} stroke="url(#flow-device)" />
        <path className="flow-stream flow-stream-late" d={RESELLER_TO_DEVICE} stroke="url(#flow-device)" />

        {[0, 0.6, 1.2].map((delay) => (
          <circle className="flow-packet flow-packet-source" key={`s${delay}`} r="4">
            <animateMotion begin={`${delay}s`} dur="1.8s" path={SOURCE_TO_RESELLER} repeatCount="indefinite" />
          </circle>
        ))}
        {[0.9, 1.8].map((delay) => (
          <g className="flow-ip-chip" key={`d${delay}`}>
            <rect height="14" rx="7" width="30" x="-15" y="-7" />
            <text dy="3.5" textAnchor="middle">IP</text>
            <animateMotion begin={`${delay}s`} dur="1.8s" path={RESELLER_TO_DEVICE} repeatCount="indefinite" />
          </g>
        ))}
      </svg>

      <div className="supply-card supply-source">
        <span className="supply-step">01 · Source network</span>
        <div className="supply-logo supply-logo-light">
          <img alt="DataImpulse" height={52} src="/dataimpulse-logo.png" width={250} />
        </div>
      </div>

      <div className="supply-card supply-reseller">
        <span className="supply-step">02 · Dataimplus by ipdokan</span>
        <div className="supply-logo supply-logo-dark">
          <img alt="ipdokan" height={184} src="/ipdokan-logo.png" width={606} />
        </div>
      </div>

      <div className="laptop">
        <span className="supply-step laptop-step">03 · Your device</span>
        <div className="laptop-screen">
          <div className="laptop-topbar"><span /><span /><span /><b>IPDOKAN PROXY</b></div>
          <div className="laptop-content">
            <div className="connected-state"><i /> PROXY CONNECTED</div>
            <div className="request-row"><span>DATAIMPULSE</span><ArrowRightIcon /><span>IPDOKAN</span><ArrowRightIcon /><span>YOU</span></div>
            <div className="ip-address">
              <span className="ip-ticker">
                {[...rotatingIps, rotatingIps[0]].map((ip, i) => <span key={i}>{ip}</span>)}
              </span>
              <small>· ROTATING IP</small>
            </div>
            <div className="laptop-chart"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            <div className="secure-copy"><span>⌁</span> Fresh residential IP, delivered</div>
          </div>
        </div>
        <div className="laptop-base"><span /></div>
      </div>

      <div className="proxy-pool"><span className="pool-icon">◎</span><span><b>90M+</b><small>RESIDENTIAL IPs</small></span><i className="pulse-dot" /></div>
      <div className="proxy-caption">DataImpulse network · resold by Dataimplus, an ipdokan site</div>
    </div>
  );
}
