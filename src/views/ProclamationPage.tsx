import { Link } from "react-router-dom";
import type { SiteContent } from "../data/defaultContent";
import { ExternalImage } from "../components/ExternalImage";
import { safeHttpUrl } from "../lib/safeUrl";

export function ProclamationPage({ content }: { content: SiteContent }) {
  const paragraphs = String(content.proclamationBody || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="page proclamation-page">
      <p className="news-breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden> / </span>
        <span>Imperial Proclamation</span>
      </p>

      <article className="proclamation proclamation-full">
        <p className="proclamation-kicker">
          <span aria-hidden>♛</span>
          Imperial Proclamation
          <span aria-hidden>♛</span>
        </p>
        <h1>{content.proclamationTitle}</h1>
        <div className="proclamation-full-body">
          {paragraphs.length === 0 ? (
            <p>No proclamation text has been set yet.</p>
          ) : (
            paragraphs.map((para, i) => <p key={i}>{para}</p>)
          )}
        </div>
        <div className="proclamation-footer">
          <p className="proclamation-motto">{content.motto}</p>
          <ExternalImage
            className="proclamation-crest proclamation-seal"
            src={
              safeHttpUrl(content.coatOfArmsUrl) || "/assets/coat-of-arms.png"
            }
            alt=""
            width={64}
            height={64}
          />
        </div>
      </article>

      <p className="institution-back">
        <Link className="btn btn-cream" to="/#proclamation">
          ← Back to home
        </Link>
      </p>
    </div>
  );
}
