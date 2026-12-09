import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalImage } from "./ExternalImage";
import {
  articleCoverUrl,
  fetchNationalNews,
  formatNewsDate,
  formatNewsDateShort,
  plainNewsSummary,
  type NationalArticle,
  type NationalNewsFeed,
} from "../lib/nationalNews";

export function NationalNews({ compact = false }: { compact?: boolean }) {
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
          setError(err.message || "National news unavailable");
          setFeed(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const latest = feed?.articles[0] ?? null;
  const homeArticles = (feed?.articles ?? []).slice(0, 2);

  if (compact) {
    return (
      <section
        className="national-news national-news-compact"
        id="national-news"
        aria-labelledby="national-news-heading"
      >
        <div className="national-news-head">
          <h2 id="national-news-heading">
            <span className="national-news-mark" aria-hidden>
              ❖
            </span>
            Latest from the Empire
          </h2>
          <Link className="national-news-all" to="/news">
            View all news →
          </Link>
        </div>

        {loading && (
          <p className="news-status" role="status">
            Loading the latest despatch…
          </p>
        )}

        {!loading && error && (
          <p className="news-status error" role="alert">
            {error}
          </p>
        )}

        {!loading && !error && homeArticles.length === 0 && (
          <p className="news-status">
            No national articles have been published yet.
          </p>
        )}

        {!loading && homeArticles.length > 0 && (
          <div className="news-home-grid">
            {homeArticles.map((article) => (
              <HomeNewsCard key={article.id} article={article} />
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      className="national-news"
      id="national-news"
      aria-labelledby="national-news-heading"
    >
      <h2 id="national-news-heading">National News</h2>
      <p className="national-news-lead">
        Latest from {feed?.paperName || "The Newfoundland Evening Herald"}.
      </p>

      {loading && (
        <p className="news-status" role="status">
          Loading the latest despatch…
        </p>
      )}

      {!loading && error && (
        <p className="news-status error" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && !latest && (
        <p className="news-status">No national articles have been published yet.</p>
      )}

      {!loading && latest && <LatestDespatch article={latest} />}
    </section>
  );
}

function HomeNewsCard({ article }: { article: NationalArticle }) {
  const cover = articleCoverUrl(article);
  const summary = plainNewsSummary(article.summary);
  return (
    <article className="news-home-card">
      <Link to={`/news/${article.id}`} className="news-home-media">
        {cover ? (
          <ExternalImage
            src={cover}
            alt=""
            width={240}
            height={160}
            fallback={<span className="news-media-fallback" aria-hidden />}
          />
        ) : (
          <span className="news-media-fallback" aria-hidden />
        )}
      </Link>
      <div className="news-home-copy">
        <h3>
          <Link to={`/news/${article.id}`}>{article.title}</Link>
        </h3>
        <time dateTime={article.createdAt}>
          {formatNewsDateShort(article.createdAt)}
        </time>
        {summary ? <p>{summary}…</p> : null}
      </div>
    </article>
  );
}

function LatestDespatch({ article }: { article: NationalArticle }) {
  const cover = articleCoverUrl(article);
  const summary = plainNewsSummary(article.summary);
  return (
    <article className="news-latest">
      {cover ? (
        <Link to={`/news/${article.id}`} className="news-latest-media">
          <ExternalImage
            src={cover}
            alt=""
            width={960}
            height={540}
            fallback={<span className="news-media-fallback" aria-hidden />}
          />
        </Link>
      ) : (
        <div className="news-latest-media news-latest-media-empty" aria-hidden />
      )}
      <div className="news-latest-body">
        <div className="news-meta">
          <span className="news-latest-label">Latest</span>
          <time dateTime={article.createdAt}>{formatNewsDate(article.createdAt)}</time>
          {article.topics[0] ? <span>{article.topics[0]}</span> : null}
        </div>
        <h3>
          <Link to={`/news/${article.id}`}>{article.title}</Link>
        </h3>
        {summary ? <p>{summary}…</p> : null}
        <div className="news-latest-actions">
          <Link
            className="btn btn-crimson news-latest-cta"
            to={`/news/${article.id}`}
          >
            Read despatch
          </Link>
          <Link className="btn news-see-all" to="/news">
            See all
          </Link>
        </div>
      </div>
    </article>
  );
}
