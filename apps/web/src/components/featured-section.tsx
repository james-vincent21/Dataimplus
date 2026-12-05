import { BookIcon, ChartIcon, ChevronDownIcon, MapPinIcon, PlugIcon } from "./icons";

const linkIcons = { network: ChartIcon, location: MapPinIcon, sessions: PlugIcon, scale: BookIcon };

const featuredLogos = [
  { name: "DataImpulse", src: "/dataimpulse-logo.png", width: 250, height: 52, tile: "light" },
  { name: "ipdokan", src: "/ipdokan-logo.png", width: 606, height: 184, tile: "dark" },
];

const companies = [
  { name: "SAMSUNG", style: "wm-wide" },
  { name: "ORACLE", style: "wm-light" },
  { name: "digital", style: "wm-boxed", prefix: "NP" },
  { name: "HubSpot", style: "wm-bold" },
  { name: "GoDaddy", style: "wm-bold" },
  { name: "CNET", style: "wm-serif" },
  { name: "amazon", style: "wm-bold" },
  { name: "airbnb", style: "wm-bold" },
  { name: "Adobe", style: "wm-bold" },
  { name: "adidas", style: "wm-bold" },
  { name: "iPROSPECT", style: "wm-wide" },
  { name: "vodafone", style: "wm-bold" },
];

const features = [
  {
    title: "Run scraping tasks",
    description: "Reliable TCP and TLS connections make scraping run end-to-end with no data gaps or manual restarts. Powered by first-party infrastructure with real-time IP health monitoring.",
    link: "Check network analytics",
    art: "network",
  },
  {
    title: "Collect data from any location",
    description: "Check localized pricing and region-specific content in 195+ countries. Target countries for free. City, state, ZIP code, and ASN targeting are offered for a small extra fee.",
    link: "Location",
    art: "location",
  },
  {
    title: "Keep sessions when you need them",
    description: "Sticky sessions keep a single IP for login and browsing, while rotating sessions assign a new IP for each request. With DataImpulse, teams do both. Sticky sessions up to 120 minutes.",
    link: "How to connect",
    art: "sessions",
  },
  {
    title: "Grow without changing your setup",
    description: "Pay-as-you-go pricing means no tier jumps, no extra fees, or forced commitments. DataImpulse offers volume-friendly pricing, so if you buy more than 1TB, the price is $0.8/GB. Custom pricing is available for 5TB+ usage and a pay per GB model lets users purchase large traffic volumes without worrying about expiration of unused bandwidth.",
    link: "Tutorials",
    art: "scale",
  },
];

function FeatureArt({ type }: { type: string }) {
  return (
    <div aria-hidden="true" className={`feature-art feature-art-${type}`}>
      <div className="art-globe" />
      <div className="art-routes"><i /><i /><i /><i /></div>
      <div className="art-server"><span /><span /><span /><b /></div>
      {type === "network" && <><div className="art-browser"><b /><i /><i /><i /></div><span className="art-pin pin-one">IP</span><span className="art-pin pin-two">IP</span><span className="art-pin pin-three">IP</span></>}
      {type === "location" && <div className="art-locations">{["Country", "State", "City", "ASN", "ZIP"].map((item) => <span key={item}><i />{item}<ChevronDownIcon className="art-chevron" /></span>)}</div>}
      {type === "sessions" && <><div className="art-browser browser-top"><b /><i /><i /><i /></div><div className="art-browser browser-bottom"><b /><i /><i /><i /></div><span className="art-tag tag-top">⟳ &nbsp;Rotating proxies</span><span className="art-tag tag-bottom">◉ &nbsp;Sticky proxies</span></>}
      {type === "scale" && <><div className="art-browser browser-one"><b /><i /><i /></div><div className="art-browser browser-two"><b /><i /><i /></div><div className="art-browser browser-three"><b /><i /><i /></div><span className="art-tag price-tag">◉ &nbsp;$0.8/GB for 1TB+</span></>}
    </div>
  );
}

export function FeaturedSection() {
  return (
    <section aria-labelledby="featured-logos-title" className="featured-logos-section">
      <h2 id="featured-logos-title">Featured</h2>
      <div className="featured-logos-marquee">
        {[0, 1].map((half) => (
          <ul aria-hidden={half === 1 || undefined} key={half}>
            {Array.from({ length: 4 }, () => featuredLogos).flat().map((logo, i) => (
              <li className={`logo-tile-${logo.tile}`} key={`${logo.name}-${i}`}>
                <img alt={half === 0 && i < featuredLogos.length ? logo.name : ""} height={logo.height} src={logo.src} width={logo.width} />
              </li>
            ))}
          </ul>
        ))}
      </div>
      <div className="good-company">
        <h2>In <em>good</em> company</h2>
        <p>Over the last 4 years our company satisfied more than 500 000+ happy customers with the right data. Be the next one who would find a reliable, flexible and quick problem solving partner.</p>
        <ul aria-label="Companies using our proxies" className="company-grid">
          {companies.map((c) => (
            <li className={c.style} key={c.name}>{c.prefix && <span>{c.prefix}</span>}{c.name}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function DataimplusSection() {
  return (
    <section aria-labelledby="dataimplus-title" className="dataimplus-section" id="dataimplus">
      <h2 className="dataimplus-title" id="dataimplus-title">What <em>you can do</em> with Data<strong>implus</strong> proxies</h2>
      <div className="feature-list">
        {features.map((feature, index) => (
          <article className={`feature-row${index % 2 ? " feature-row-reverse" : ""}`} key={feature.title}>
            <div className="feature-copy">
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
              <a href="#about">{(() => { const LinkIcon = linkIcons[feature.art as keyof typeof linkIcons]; return <LinkIcon />; })()}{feature.link}</a>
            </div>
            <FeatureArt type={feature.art} />
          </article>
        ))}
      </div>
    </section>
  );
}
