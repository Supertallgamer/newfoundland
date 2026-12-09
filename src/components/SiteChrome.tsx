import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import type { SiteContent } from "../data/defaultContent";
import {
  ADMIN_AUTH_EVENT,
  fetchAdminSession,
} from "../lib/adminAuth";
import {
  handleSmoothAnchorClick,
  scrollToHash,
} from "../lib/smoothScroll";
import { safeHttpUrl } from "../lib/safeUrl";
import { IconBuilding, IconDiscord, IconWiki, IconYt } from "./Heraldry";
import { ExternalImage } from "./ExternalImage";

const NAV = [
  { href: "/crown", label: "The Crown" },
  { href: "/government", label: "Government" },
  { href: "/parliament", label: "Parliament" },
  { href: "/news", label: "National News" },
  { href: "/#empire", label: "Empire" },
  { href: "/lawbook", label: "Lawbook" },
  { href: "/citizenship", label: "Citizenship" },
];

export function SiteChrome({
  content,
  children,
}: {
  content: SiteContent;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const location = useLocation();
  const countryUrl = safeHttpUrl(content.countryUrl);
  const wikiUrl = safeHttpUrl(content.wikiUrl);
  const youtubeUrl = safeHttpUrl(content.youtubeUrl);
  const discordUrl = safeHttpUrl(content.discordUrl);
  const crestUrl = safeHttpUrl(content.coatOfArmsUrl) || "/assets/coat-of-arms.png";

  useEffect(() => {
    // Never probe /api/admin/session on public pages — that request should
    // not appear in a visitor's network console.
    if (!location.pathname.startsWith("/admin")) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    const refresh = () => {
      fetchAdminSession().then((session) => {
        if (!cancelled) setIsAdmin(Boolean(session.authenticated));
      });
    };
    refresh();
    window.addEventListener(ADMIN_AUTH_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(ADMIN_AUTH_EVENT, refresh);
    };
  }, [location.pathname]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    if (location.pathname !== "/" || !location.hash) return;
    // Smooth-scroll to in-page targets (proclamation, empire, …).
    const frame = window.requestAnimationFrame(() => {
      scrollToHash(location.hash);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);

  return (
    <div className="site">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <ExternalImage
              src={crestUrl}
              alt="Coat of arms"
              width={44}
              height={52}
              loading="eager"
            />
            <div className="brand-title">{content.siteTitle}</div>
          </Link>
          <nav className="nav nav-desktop" aria-label="Primary">
            {NAV.map((item) =>
              item.href.includes("#") ? (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={handleSmoothAnchorClick}
                >
                  {item.label}
                </a>
              ) : (
                <Link key={item.href} to={item.href}>
                  {item.label}
                </Link>
              ),
            )}
          </nav>
          <div className="top-actions">
            {countryUrl ? (
              <a
                className="btn btn-gold top-actions-desktop"
                href={countryUrl}
                target="_blank"
                rel="noreferrer"
              >
                Parlamentum
              </a>
            ) : null}
            {isAdmin ? (
              <Link className="btn btn-gold top-actions-desktop" to="/admin">
                Admin
              </Link>
            ) : null}
            <button
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
              <span aria-hidden>{menuOpen ? "✕" : "☰"}</span>
            </button>
          </div>
        </div>
        {menuOpen ? (
          <nav id="mobile-nav" className="nav-mobile" aria-label="Mobile">
            {NAV.map((item) =>
              item.href.includes("#") ? (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(event) => {
                    handleSmoothAnchorClick(event);
                    setMenuOpen(false);
                  }}
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              ),
            )}
            {countryUrl ? (
              <a
                href={countryUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setMenuOpen(false)}
              >
                Parlamentum
              </a>
            ) : null}
            {isAdmin ? (
              <Link to="/admin" onClick={() => setMenuOpen(false)}>
                Admin
              </Link>
            ) : null}
          </nav>
        ) : null}
      </header>
      <main className="site-main">{children}</main>
      <div className="site-end">
        <div className="motto-rail" aria-hidden />
        <div className="motto-banner">{content.motto}</div>
        <footer className="footer">
          <div className="footer-inner">
            <div className="footer-top">
              <div className="brand">
                <ExternalImage src={crestUrl} alt="" width={44} height={52} />
                <div className="brand-title">{content.siteTitle}</div>
              </div>
              <div className="footer-links">
                <Link to="/about">About the Empire</Link>
                <Link to="/lawbook">Imperial Lawbook</Link>
                <Link to="/contact">Contact</Link>
                {countryUrl ? (
                  <a href={countryUrl} target="_blank" rel="noreferrer">
                    Country page
                  </a>
                ) : null}
                {isAdmin ? <Link to="/admin">Admin</Link> : null}
              </div>
              <div className="socials">
                {countryUrl ? (
                  <a
                    href={countryUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Parlamentum country page"
                    aria-label="Parlamentum country page"
                  >
                    <IconBuilding />
                  </a>
                ) : null}
                {wikiUrl ? (
                  <a
                    href={wikiUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Dominion of Newfoundland wiki"
                    aria-label="Dominion of Newfoundland wiki"
                  >
                    <IconWiki />
                  </a>
                ) : null}
                {youtubeUrl ? (
                  <a
                    href={youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="YouTube"
                    aria-label="YouTube"
                  >
                    <IconYt />
                  </a>
                ) : null}
                {discordUrl ? (
                  <a
                    href={discordUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Discord"
                    aria-label="Discord"
                  >
                    <IconDiscord />
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
