import { Link } from "react-router-dom";
import type { SiteContent } from "../data/defaultContent";
import { NationalNews } from "../components/NationalNews";
import { safeHttpUrl } from "../lib/safeUrl";
import { handleSmoothAnchorClick } from "../lib/smoothScroll";
import { ExternalImage } from "../components/ExternalImage";

const FEATURES = [
  {
    id: "crown",
    title: "The Crown",
    body: "The Sovereign and the Constitutional Realm",
    image: "/assets/card-crown.jpg",
    path: "/crown",
  },
  {
    id: "parliament",
    title: "Parliament",
    body: "The Representative Voice of the Empire",
    image: "/assets/card-parliament.jpg",
    path: "/parliament",
  },
  {
    id: "government",
    title: "The Royal Government",
    body: "Administration, Policy, and the Imperial Service",
    image: "/assets/card-government.jpg",
    path: "/government",
  },
  {
    id: "lawbook",
    title: "Imperial Lawbook",
    body: "Proclamations, Laws and Decrees",
    image: "/assets/card-news.jpg",
    path: "/lawbook",
  },
] as const;

/** Match the mockup institution strip — icons cropped from the reference art. */
const HOME_INSTITUTIONS = [
  {
    id: "household",
    path: "/peers-and-orders",
    title: "Royal Household",
    blurb: "The Household of the Crown",
    icon: "/assets/inst-icons/household.png",
  },
  {
    id: "commons",
    path: "/parliament",
    title: "House of Commons",
    blurb: "The Elected Chamber",
    icon: "/assets/inst-icons/commons.png",
  },
  {
    id: "military",
    path: "/armed-forces",
    title: "Armed Forces",
    blurb: "The Imperial Defence",
    icon: "/assets/inst-icons/forces.png",
  },
  {
    id: "colonial",
    path: "/foreign-office",
    title: "Colonial Office",
    blurb: "The Empire and its Dominions",
    icon: "/assets/inst-icons/colonial.png",
  },
  {
    id: "courts",
    path: "/territories",
    title: "Courts",
    blurb: "Justice under the Crown",
    icon: "/assets/inst-icons/courts.png",
  },
] as const;

export function HomePage({ content }: { content: SiteContent }) {
  const discordUrl =
    safeHttpUrl(content.discordUrl) || "https://discord.gg/sNjAyqJCFh";

  return (
    <>
      <section className="hero">
        <div className="hero-bg" aria-hidden />
        <div className="hero-flag" aria-hidden />
        <div className="hero-inner">
          <p className="hero-brand">{content.siteTitle}</p>
          <p className="hero-ribbon">{content.tagline}</p>
          <div className="hero-actions">
            <a
              className="btn btn-crimson"
              href={discordUrl}
              target="_blank"
              rel="noreferrer"
            >
              ENTER THE IMPERIAL DISCORD
            </a>
            <a
              className="btn btn-cream"
              href="#proclamation"
              onClick={handleSmoothAnchorClick}
            >
              Read the Imperial Proclamation
            </a>
          </div>
        </div>
      </section>

      <div className="section home-body">
        <section className="feature-row" aria-label="Principal offices">
          {FEATURES.map((item) => (
            <Link
              key={item.id}
              id={item.id}
              className="feature feature-link"
              to={item.path}
            >
              <div
                className="feature-photo"
                style={{ backgroundImage: `url(${item.image})` }}
              />
              <div className="feature-copy">
                <h2>{item.title}</h2>
                <p>{item.body}</p>
                <span className="feature-chevron" aria-hidden>
                  ›
                </span>
              </div>
            </Link>
          ))}
        </section>

        <section className="institutions" id="empire">
          <div className="institutions-head">
            <span className="institutions-rule" aria-hidden />
            <span className="institutions-ornament" aria-hidden>
              ❦
            </span>
            <h2>Imperial Institutions</h2>
            <span className="institutions-ornament" aria-hidden>
              ❦
            </span>
            <span className="institutions-rule" aria-hidden />
          </div>
          <div className="inst-grid">
            {HOME_INSTITUTIONS.map((item) => (
              <Link
                key={item.id}
                className="inst-card"
                to={item.path}
                id={item.id === "military" ? "military" : undefined}
              >
                <span className="inst-frame" aria-hidden />
                <span className="inst-icon" aria-hidden>
                  <img
                    src={item.icon}
                    alt=""
                    width={72}
                    height={72}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <strong>{item.title}</strong>
                <span className="inst-blurb">{item.blurb}</span>
                <span className="inst-chevron" aria-hidden>
                  ›
                </span>
              </Link>
            ))}
          </div>
        </section>

        <div className="home-desk">
          <NationalNews compact />
          <section className="proclamation-wrap" id="proclamation">
            <div className="proclamation">
              <p className="proclamation-kicker">
                <span aria-hidden>♛</span>
                Imperial Proclamation
                <span aria-hidden>♛</span>
              </p>
              <h2>{content.proclamationTitle}</h2>
              <p className="proclamation-body">{content.proclamationBody}</p>
              <div className="proclamation-footer">
                <span className="proclamation-more">
                  Read the Full Proclamation →
                </span>
                <ExternalImage
                  className="proclamation-crest proclamation-seal"
                  src={
                    safeHttpUrl(content.coatOfArmsUrl) ||
                    "/assets/coat-of-arms.png"
                  }
                  alt=""
                  width={48}
                  height={48}
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
