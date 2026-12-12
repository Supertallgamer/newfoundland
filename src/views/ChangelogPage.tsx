import { Link } from "react-router-dom";
import { CHANGELOG, latestChangelogVersion } from "../data/changelog";

export function ChangelogPage() {
  const latest = latestChangelogVersion();

  return (
    <div className="page changelog-page">
      <h1>Changelog</h1>
      <p className="institution-blurb">
        Official record of Dominion site updates. Current release{" "}
        <strong>v{latest}</strong>. New versions are cut when the site is
        updated and published — not on every work-in-progress change.
      </p>
      <ol className="changelog-list">
        {CHANGELOG.map((entry) => (
          <li key={entry.version} className="changelog-entry">
            <header className="changelog-entry-head">
              <h2>
                v{entry.version}{" "}
                <span className="changelog-title">{entry.title}</span>
              </h2>
              <time dateTime={entry.date}>{entry.date}</time>
            </header>
            <ul>
              {entry.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="institution-back">
        <Link to="/">← Back home</Link>
      </p>
    </div>
  );
}
