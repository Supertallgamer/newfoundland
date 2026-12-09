import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ExternalImage } from "../components/ExternalImage";
import {
  coverDuplicatedInBody,
  fetchNationalArticle,
  formatNewsDate,
  renderHeraldBody,
  type NationalArticle,
} from "../lib/nationalNews";
import { safeHttpUrl } from "../lib/safeUrl";

export function NewsArticlePage() {
  const { id = "" } = useParams();
  const [article, setArticle] = useState<NationalArticle | null>(null);
  const [paperName, setPaperName] = useState("The Newfoundland Evening Herald");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!id) {
      setError("Missing article");
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchNationalArticle(id)
      .then((data) => {
        if (!cancelled) {
          setArticle(data.article);
          setPaperName(data.paperName);
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setArticle(null);
          setError(err.message || "Article not found");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const cover = article
    ? (() => {
        const raw = String(article.coverUrl || "").trim();
        if (/^\/api\/media\/k\/[a-f0-9]{64}$/i.test(raw)) return raw;
        return safeHttpUrl(article.coverUrl);
      })()
    : null;
  const bodyHasCover =
    article && cover
      ? coverDuplicatedInBody(article.coverUrl, article.body)
      : false;
  // Prefer a single hero image: if body embeds the cover, keep the body copy
  // and skip a second hero; otherwise show the cover hero.
  const showHero = Boolean(cover && !bodyHasCover);
  const bodyHtml = article
    ? renderHeraldBody(article.body, {
        skipImageUrls: showHero ? [article.coverUrl] : [],
      })
    : "";

  return (
    <article className="page news-article-page">
      <p className="news-breadcrumb">
        <Link to="/news">National News</Link>
        <span aria-hidden> / </span>
        <span>{paperName}</span>
      </p>

      {loading && <p className="news-status">Loading despatch…</p>}
      {!loading && error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!loading && article && (
        <>
          <p className="news-kicker">
            {paperName}
            <span aria-hidden> · </span>
            <time dateTime={article.createdAt}>
              {formatNewsDate(article.createdAt)}
            </time>
          </p>
          <h1 className="news-headline">{article.title}</h1>
          <div className="news-article-meta">
            {article.author ? <span>By {article.author}</span> : null}
            {article.topics[0] ? <span>{article.topics[0]}</span> : null}
            {article.views ? <span>{article.views} views</span> : null}
          </div>
          {showHero ? (
            <figure className="news-hero-figure">
              <ExternalImage src={cover!} alt="" width={1200} height={800} />
            </figure>
          ) : null}
          <div
            className="news-article-body"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />
          <p className="news-source">
            Source: {paperName} on Parlamentum.
            {safeHttpUrl(article.sourceUrl) ? (
              <>
                {" "}
                <a
                  href={safeHttpUrl(article.sourceUrl)!}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open original
                </a>
              </>
            ) : null}
          </p>
        </>
      )}
    </article>
  );
}
