import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalImage } from "../components/ExternalImage";
import {
  articleCoverUrl,
  fetchNationalNews,
  formatNewsDate,
  plainNewsSummary,
  type NationalArticle,
  type NationalNewsFeed,
} from "../lib/nationalNews";

export function NewsIndexPage() {
  const [feed, setFeed] = useState<NationalNewsFeed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchNationalNews()
      .then((data) => {
        if (!cancelled) {
          setFeed(data);
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setFeed(null);
          setError(err.message || "National news unavailable");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const articles = feed?.articles ?? [];
  const paperName = feed?.paperName || "The Newfoundland Evening Herald";

  return (
    <div className="page news-index-page">
      <p className="news-breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden> / </span>
        <span>National News</span>
      </p>
      <div className="ornament">Evening Herald</div>
      <h1>National News</h1>
      <p className="institution-blurb">
        All despatches from {paperName}. Open any article to read the full
        report.
      </p>

      {loading && (
        <p className="news-status" role="status">
          Loading the paper…
        </p>
      )}
      {!loading && error && (
        <p className="news-status error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && articles.length === 0 && (
        <p className="news-status">No articles have been published yet.</p>
      )}

      {!loading && articles.length > 0 ? (
        <ul className="news-index-list">
          {articles.map((article) => (
            <li key={article.id}>
              <NewsIndexCard article={article} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function NewsIndexCard({ article }: { article: NationalArticle }) {
  const cover = articleCoverUrl(article);
  const summary = plainNewsSummary(article.summary);
  return (
    <article className="news-index-card">
      {cover ? (
        <Link to={`/news/${article.id}`} className="news-index-media">
          <ExternalImage
            src={cover}
            alt=""
            width={960}
            height={540}
            fallback={<span className="news-media-fallback" aria-hidden />}
          />
        </Link>
      ) : (
        <div className="news-index-media news-index-media-empty" aria-hidden />
      )}
      <div className="news-index-copy">
        <time className="news-index-date" dateTime={article.createdAt}>
          {formatNewsDate(article.createdAt)}
        </time>
        <h2>
          <Link to={`/news/${article.id}`}>{article.title}</Link>
        </h2>
        {summary ? <p>{summary}…</p> : null}
        <Link className="btn btn-crimson news-index-cta" to={`/news/${article.id}`}>
          Read despatch
        </Link>
      </div>
    </article>
  );
}
