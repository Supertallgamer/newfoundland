import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CITIZEN_AUTH_EVENT,
  fetchCitizenSession,
  type Citizen,
} from "../lib/citizenAuth";

type VoteSummary = {
  id: string;
  title: string;
  summary: string;
  status: string;
  createdBy: string;
  totalBallots: number;
  options: Array<{ id: string; label: string; votes: number }>;
};

export function VotesPage() {
  const [citizen, setCitizen] = useState<Citizen | null>(null);
  const [votes, setVotes] = useState<VoteSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const refreshAuth = () => {
      fetchCitizenSession().then((session) => {
        if (!cancelled) {
          setCitizen(session.authenticated ? session.citizen || null : null);
        }
      });
    };
    refreshAuth();
    window.addEventListener(CITIZEN_AUTH_EVENT, refreshAuth);
    return () => {
      cancelled = true;
      window.removeEventListener(CITIZEN_AUTH_EVENT, refreshAuth);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/votes", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not load votes");
        if (!cancelled) {
          setVotes(data.votes || []);
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="page votes-page">
      <h1>Public votes</h1>
      <p className="institution-blurb">
        Referenda and law questions published by the Crown administration.
        Anyone may read the tallies; casting a ballot requires citizen sign-in.
      </p>
      {loading ? (
        <p className="news-status" role="status">
          Loading votes…
        </p>
      ) : null}
      {error ? (
        <p className="news-status error" role="alert">
          {error}
        </p>
      ) : null}

      {!loading && !error && votes.length === 0 ? (
        <p className="news-status">
          No public votes have been opened by the administration yet.
        </p>
      ) : null}

      <ul className="vote-list">
        {votes.map((vote) => (
          <li key={vote.id} className="vote-card">
            <Link to={`/votes/${vote.id}`}>
              <strong>{vote.title}</strong>
            </Link>
            <p>{vote.summary}</p>
            <p className="note">
              {vote.status} · {vote.totalBallots} ballot
              {vote.totalBallots === 1 ? "" : "s"} · by {vote.createdBy}
            </p>
          </li>
        ))}
      </ul>

      {citizen?.status === "approved" ? (
        <p className="note">
          Open a question above to cast your ballot. New votes are published by
          staff in Admin.
        </p>
      ) : citizen ? (
        <p className="note">
          Your application is awaiting approval.{" "}
          <Link to="/citizenship">View status</Link>
        </p>
      ) : (
        <p className="note">
          <Link to="/login">Sign in</Link> as an approved citizen to cast a
          ballot, or <Link to="/register">apply for citizenship</Link>.
        </p>
      )}
    </div>
  );
}
