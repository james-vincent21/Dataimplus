"use client";

import { HeroEarth } from "./hero-earth";
import { GridIcon } from "./icons";
import { ProxyVisual } from "./proxy-visual";
import { openAuth } from "./site-header";

const useCases = ["Web scraping", "AI training data", "Ad verification", "Price monitoring", "SEO monitoring"];

export function Hero() {
  return (
      <main className="site-shell" id="home">
      <HeroEarth />

      <section className="hero-grid">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-pulse" /> Official reseller of <strong>DataImpulse</strong></div>
          <h1>Buy DataImpulse<br />proxies <em>from us.</em></h1>
          <p className="hero-description">Dataimplus is an official reseller of DataImpulse, brought to you by ipdokan. Get ethical residential IPs in 195+ countries, so you can collect the data your business runs on.</p>
          <div className="use-case-list" id="use-cases">
            {useCases.map((item) => <span key={item}>{item}</span>)}
          </div>
          <div className="hero-actions" id="get-started">
            <button className="button" onClick={() => openAuth("signup")} type="button"><GridIcon /> Create account</button>
            <a className="button button-outline" href="#about">Talk to our team</a>
          </div>
          <div className="hero-proof"><strong>195+</strong> countries <i /> <strong>90M+</strong> ethical residential IPs <i /> built to scale with you</div>
        </div>
        <div className="hero-art" id="modules"><ProxyVisual /></div>
      </section>

      <footer className="trust-bar" id="about">
        <span className="trust-stars">★★★★★</span>
        <span><strong>4.8/5</strong> on G2</span>
        <i />
        <span>Trusted by <strong>500,000+</strong> customers</span>
      </footer>
      </main>
  );
}
