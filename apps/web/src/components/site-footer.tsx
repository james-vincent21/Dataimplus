/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import { BrandMark } from "./brand-mark";
import { VerifiedBadge } from "./verified-badge";

// TODO: replace these placeholders with the real Dataimplus contact details and links.
const contact = {
  support: "support@dataimplus.com",
  billing: "billing@dataimplus.com",
  sales: "sales@dataimplus.com",
  partners: "partners@dataimplus.com",
  info: "info@dataimplus.com",
  chatUrl: "#chat",
  telegramUrl: "#telegram",
};

const socials = [
  { label: "Facebook", href: "#", icon: <path d="M14 8h2.5V4.5H14c-2.5 0-4 1.6-4 4V10H8v3.5h2V20h3.5v-6.5H16l.5-3.5h-3V8.6c0-.4.2-.6.5-.6z" fill="currentColor" stroke="none" /> },
  { label: "LinkedIn", href: "#", icon: <><path d="M6 10v8M6 6.5v.01M10 18v-8M10 13.5c0-2 1.3-3.5 3.2-3.5S16 11.3 16 13.5V18" /></> },
  { label: "Instagram", href: "#", icon: <><rect height="14" rx="4" width="14" x="5" y="5" /><circle cx="12" cy="12" r="3.2" /><path d="M16.2 7.8v.01" /></> },
  { label: "YouTube", href: "#", icon: <><rect height="12" rx="3.5" width="16" x="4" y="6" /><path d="M10.5 9.5v5l4-2.5z" fill="currentColor" /></> },
];

const linkGroups = [
  { title: "Products", links: ["Residential Proxies", "Datacenter Proxies", "Mobile Proxies", "Premium Residential"] },
  { title: "Privacy & TOS", links: ["Privacy policy", "Terms of service", "Refund policy", "Report abuse"] },
  { title: "General", links: ["Use cases", "Locations", "About us", "Tutorials", "Blog", "Contact"] },
];

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" className="footer-icon" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
      {children}
    </svg>
  );
}

const icons = {
  headset: <><path d="M5 14v-2a7 7 0 0 1 14 0v2" /><rect height="5.5" rx="1.5" width="3.5" x="4" y="13" /><rect height="5.5" rx="1.5" width="3.5" x="16.5" y="13" /></>,
  card: <><rect height="12" rx="2" width="16" x="4" y="6" /><path d="M4 10h16M7.5 14.5h4" /></>,
  briefcase: <><rect height="11" rx="2" width="16" x="4" y="8" /><path d="M9 8V6.5A1.5 1.5 0 0 1 10.5 5h3A1.5 1.5 0 0 1 15 6.5V8M4 13h16" /></>,
  handshake: <><path d="m3.5 11 4-4 4.5 3 4.5-3 4 4-8.5 7z" /><path d="m9.5 13 2 2M12 11.5l2.5 2.5" /></>,
  mail: <><rect height="12" rx="2" width="16" x="4" y="6" /><path d="m4.5 7 7.5 6 7.5-6" /></>,
  chat: <><path d="M5 6h14v9.5H10L6 19v-3.5H5z" /><path d="M9 11h.01M12 11h.01M15 11h.01" /></>,
  bubble: <><rect height="13" rx="2" width="13" x="5.5" y="5" /><path d="M9 21h6" /></>,
  send: <path d="M20 4 3.5 11l6 2.5L20 4l-6.5 16-4-6.5" />,
  arrow: <path d="M5 12h13m-5-5 5 5-5 5" />,
};

const contactCards = [
  { icon: icons.headset, title: "Technical support", text: "Proxies, account, API", email: contact.support },
  { icon: icons.card, title: "Billing and payments", text: "Invoices, refunds, cards", email: contact.billing },
  { icon: icons.briefcase, title: "Sales and enterprise", text: "Custom volumes and pricing", email: contact.sales },
  { icon: icons.handshake, title: "Partnerships", text: "Integrations, affiliates, ads", email: contact.partners },
  { icon: icons.mail, title: "General inquiries", text: "Anything not listed here", email: contact.info },
];

export function SiteFooter() {
  return (
    <footer className="site-footer" id="contact">
      <div className="footer-grid">
        <div className="footer-brand">
          <BrandMark />
          <p>Official reseller of DataImpulse residential, mobile, and datacenter proxies, with fast local support.</p>

          <div className="footer-partners">
            <div className="footer-partner">
              <span>Official reseller of <VerifiedBadge /></span>
              <div className="footer-partner-logo footer-partner-light"><img alt="DataImpulse" height={52} src="/dataimpulse-logo.png" width={250} /></div>
            </div>
            <div className="footer-partner">
              <span>A site by</span>
              <div className="footer-partner-logo footer-partner-dark"><img alt="ipdokan" height={184} src="/ipdokan-logo.png" width={606} /></div>
            </div>
          </div>

          <div className="footer-socials">
            {socials.map((s) => (
              <a aria-label={s.label} href={s.href} key={s.label}><Icon>{s.icon}</Icon></a>
            ))}
          </div>
        </div>

        <div className="footer-contact">
          <h2 className="footer-heading">Contact us</h2>
          <div className="contact-grid">
            {contactCards.map((c) => (
              <div className="contact-card" key={c.title}>
                <span className="contact-icon"><Icon>{c.icon}</Icon></span>
                <div>
                  <h3>{c.title}</h3>
                  <p>{c.text}</p>
                  <a href={`mailto:${c.email}`}>{c.email}</a>
                </div>
              </div>
            ))}
            <div className="contact-card contact-card-live">
              <span className="contact-icon"><Icon>{icons.chat}</Icon></span>
              <div>
                <h3>Live chat</h3>
                <p>Fastest answer, 24/7.</p>
                <a className="contact-action" href={contact.chatUrl}><Icon>{icons.bubble}</Icon>Open chat<Icon>{icons.arrow}</Icon></a>
                <a className="contact-action" href={contact.telegramUrl}><Icon>{icons.send}</Icon>Telegram<Icon>{icons.arrow}</Icon></a>
              </div>
            </div>
          </div>
        </div>

        <nav aria-label="Footer" className="footer-links">
          {linkGroups.map((group) => (
            <div className="footer-link-group" key={group.title}>
              <h2 className="footer-heading">{group.title}</h2>
              <ul>
                {group.links.map((link) => (
                  <li key={link}><a href={group.title === "Products" ? "/products" : link === "Blog" ? "/blog" : "#"}>{link}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Dataimplus. All rights reserved.</span>
        <span>DataImpulse is a trademark of its respective owner. Dataimplus is an independent authorized reseller.</span>
      </div>
    </footer>
  );
}
