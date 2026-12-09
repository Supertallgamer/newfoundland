import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ExternalImage } from "../components/ExternalImage";
import {
  fetchParlamentumMember,
  type ParlamentumMember,
} from "../lib/parlamentumMembers";
import { safeHttpUrl } from "../lib/safeUrl";

function rosterFromSearch(raw: string | null): "government" | "parliament" {
  return raw === "government" ? "government" : "parliament";
}

export function MemberDetailPage() {
  const { id = "" } = useParams();
  const [search] = useSearchParams();
  const roster = rosterFromSearch(search.get("from"));
  const backPath = roster === "government" ? "/government" : "/parliament";
  const backLabel =
    roster === "government" ? "← Back to Government" : "← Back to Parliament";
  const crumbLabel = roster === "government" ? "Government" : "Parliament";
  const ornament = roster === "government" ? "Government" : "Parliament";

  const [member, setMember] = useState<ParlamentumMember | null>(null);
  const [stateName, setStateName] = useState("the Dominion");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!id) {
      setError("Missing member");
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchParlamentumMember(id)
      .then(({ member: next, feed }) => {
        if (!cancelled) {
          setMember(next);
          setStateName(feed.stateName);
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setMember(null);
          setError(err.message || "Member not found");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Prefer a real Parlamentum dossier URL — never a same-origin media proxy path.
  const profile = (() => {
    const raw = member?.profileUrl?.trim() || "";
    if (raw && !raw.startsWith("/api/media/") && safeHttpUrl(raw)) {
      return safeHttpUrl(raw);
    }
    if (member?.id) {
      return safeHttpUrl(
        `https://parlamentum.org/profile/${encodeURIComponent(member.id)}`,
      );
    }
    return null;
  })();

  return (
    <div className="page member-detail-page">
      <p className="news-breadcrumb">
        <Link to="/#empire">Imperial Institutions</Link>
        <span aria-hidden> / </span>
        <Link to={backPath}>{crumbLabel}</Link>
        <span aria-hidden> / </span>
        <span>{member?.name || "Member"}</span>
      </p>

      {loading && <p className="news-status">Loading member…</p>}
      {!loading && error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!loading && member && (
        <>
          <div className="member-detail-hero">
            <div className="member-detail-avatar">
              {member.avatarUrl ? (
                <ExternalImage
                  src={member.avatarUrl}
                  alt=""
                  width={120}
                  height={120}
                  fallback={
                    <span className="member-avatar-fallback" aria-hidden>
                      {member.name.slice(0, 1)}
                    </span>
                  }
                />
              ) : (
                <span className="member-avatar-fallback" aria-hidden>
                  {member.name.slice(0, 1)}
                </span>
              )}
            </div>
            <div>
              <div className="ornament">{ornament}</div>
              <h1>{member.name}</h1>
              <p className="institution-blurb">{member.roleLabel}</p>
              {member.region ? (
                <p className="note">Region: {member.region}</p>
              ) : null}
            </div>
          </div>

          <section className="institution-block">
            <h2>About this office</h2>
            <p>{member.description}</p>
            <p className="note">
              Record drawn from live Parlamentum data for {stateName}.
            </p>
          </section>

          <div className="member-detail-actions">
            <Link className="btn btn-cream" to={backPath}>
              {backLabel}
            </Link>
            {profile ? (
              <a
                className="btn btn-crimson"
                href={profile}
                target="_blank"
                rel="noreferrer"
              >
                Open on Parlamentum
              </a>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
