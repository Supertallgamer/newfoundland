import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import type { SiteContent } from "../data/defaultContent";
import { latestChangelogVersion } from "../data/changelog";
import {
  ADMIN_AUTH_EVENT,
  fetchAdminSession,
} from "../lib/adminAuth";
import {
  CITIZEN_AUTH_EVENT,
  fetchCitizenSession,
  logoutCitizen,
  type Citizen,
} from "../lib/citizenAuth";
import {
  detectDeviceLayout,
  type DeviceLayout,
} from "../lib/deviceLayout";
import {
  handleSmoothAnchorClick,
  scrollToHash,
} from "../lib/smoothScroll";
import { safeHttpUrl } from "../lib/safeUrl";
import { IconBuilding, IconDiscord, IconWiki, IconYt } from "./Heraldry";
import { ExternalImage } from "./ExternalImage";

/** Primary pages — Changelog lives only in the action buttons (no duplicate). */
const NAV = [
  { href: "/crown", label: "Crown" },
  { href: "/government", label: "Government" },
  { href: "/parliament", label: "Parliament" },
  { href: "/news", label: "News" },
  { href: "/#empire", label: "Empire" },
  { href: "/lawbook", label: "Lawbook" },
  { href: "/citizenship", label: "Citizenship" },
  { href: "/votes", label: "Votes" },
  { href: "/chat", label: "Chat" },
];

const MOBILE_NAV = [
  ...NAV,
  { href: "/changelog", label: "Changelog" },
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
  const [citizen, setCitizen] = useState<Citizen | null>(null);
  const [device, setDevice] = useState<DeviceLayout>("desktop");
  const location = useLocation();
  const countryUrl = safeHttpUrl(content.countryUrl);
  const wikiUrl = safeHttpUrl(content.wikiUrl);
  const youtubeUrl = safeHttpUrl(content.youtubeUrl);
  const discordUrl = safeHttpUrl(content.discordUrl);
  const crestUrl = safeHttpUrl(content.coatOfArmsUrl) || "/assets/coat-of-arms.png";
  const changelogVersion = latestChangelogVersion();
  const showAdmin = Boolean(isAdmin || citizen?.isStaff);

  useEffect(() => {
    const apply = () => setDevice(detectDeviceLayout());
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      // Prefer citizen session staff flag so public pages do not need a
      // dedicated admin probe. Still refresh admin state on /admin.
      fetchCitizenSession().then((session) => {
        if (cancelled) return;
        const next = session.authenticated ? session.citizen || null : null;
        setCitizen(next);
        if (next?.isStaff) setIsAdmin(true);
      });
      if (location.pathname.startsWith("/admin")) {
        fetchAdminSession().then((session) => {
          if (!cancelled) setIsAdmin(Boolean(session.authenticated));
        });
      }
    };
    refresh();
    window.addEventListener(CITIZEN_AUTH_EVENT, refresh);
    window.addEventListener(ADMIN_AUTH_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(CITIZEN_AUTH_EVENT, refresh);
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
    const frame = window.requestAnimationFrame(() => {
      scrollToHash(location.hash);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);

  return (
    <div className="site" data-device={device}>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-row">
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
            <div className="top-actions">
              <Link
                className="btn btn-cream top-actions-desktop changelog-btn"
                to="/changelog"
                title={`Changelog v${changelogVersion}`}
              >
                v{changelogVersion}
              </Link>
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
              {citizen ? (
                <button
                  type="button"
                  className="btn btn-cream top-actions-desktop"
                  onClick={() => logoutCitizen()}
                >
                  Sign&nbsp;out
                </button>
              ) : (
                <Link className="btn btn-cream top-actions-desktop" to="/login">
                  Sign&nbsp;in
                </Link>
              )}
              {showAdmin ? (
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
                <span className="sr-only">
                  {menuOpen ? "Close menu" : "Open menu"}
                </span>
                <span aria-hidden>{menuOpen ? "✕" : "☰"}</span>
              </button>
            </div>
          </div>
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
        </div>
        {menuOpen ? (
          <nav id="mobile-nav" className="nav-mobile" aria-label="Mobile">
            {MOBILE_NAV.map((item) =>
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
            {citizen ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void logoutCitizen();
                }}
              >
                Sign out ({citizen.displayName})
              </button>
            ) : (
              <>
                <Link to="/login" onClick={() => setMenuOpen(false)}>
                  Sign in
                </Link>
                <Link to="/register" onClick={() => setMenuOpen(false)}>
                  Apply
                </Link>
              </>
            )}
            {showAdmin ? (
              <Link to="/admin" onClick={() => setMenuOpen(false)}>
                Admin
              </Link>
            ) : null}
          </nav>
        ) : null}
      </header>
      <main className="site-main">{children}</main>
      {device === "phone" ? (
        <nav className="phone-dock" aria-label="Phone shortcuts">
          <Link to="/">Home</Link>
          <Link to="/votes">Votes</Link>
          <Link to="/chat">Chat</Link>
          <Link to="/changelog">Updates</Link>
          {showAdmin ? <Link to="/admin">Admin</Link> : null}
          {citizen ? (
            <button type="button" onClick={() => logoutCitizen()}>
              Out
            </button>
          ) : (
            <Link to="/login">In</Link>
          )}
        </nav>
      ) : null}
      {device === "tablet" ? (
        <nav className="tablet-rail" aria-label="iPad shortcuts">
          <Link to="/changelog" className="tablet-rail-changelog">
            v{changelogVersion}
          </Link>
          <Link to="/citizenship">Citizenship</Link>
          <Link to="/votes">Votes</Link>
          <Link to="/chat">Chat</Link>
          {showAdmin ? <Link to="/admin">Admin</Link> : null}
        </nav>
      ) : null}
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
                <Link to="/changelog">Changelog</Link>
                <Link to="/contact">Contact</Link>
                {countryUrl ? (
                  <a href={countryUrl} target="_blank" rel="noreferrer">
                    Country page
                  </a>
                ) : null}
                {showAdmin ? <Link to="/admin">Admin</Link> : null}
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
