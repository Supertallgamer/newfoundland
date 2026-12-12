import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CITIZEN_AUTH_EVENT,
  fetchCitizenSession,
  type Citizen,
} from "../lib/citizenAuth";

type VoteDetail = {
  id: string;
  title: string;
  summary: string;
  status: string;
  createdBy: string;
  totalBallots: number;
  myOptionId: string | null;
  options: Array<{ id: string; label: string; votes: number }>;
};

export function VoteDetailPage() {
  const { id = "" } = useParams();
  const [citizen, setCitizen] = useState<Citizen | null>(null);
  const [vote, setVote] = useState<VoteDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [optionId, setOptionId] = useState("");
  const [busy, setBusy] = useState(false);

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
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/votes/${encodeURIComponent(id)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Vote not found");
        if (!cancelled) {
          setVote(data.vote);
          setOptionId(data.vote?.myOptionId || "");
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setVote(null);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, citizen?.id]);

  async function onVote(e: FormEvent) {
    e.preventDefault();
    if (!citizen || !optionId || !id) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/votes/${encodeURIComponent(id)}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not cast ballot");
      setVote(data.vote);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cast ballot");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <p className="news-status" role="status">
          Loading vote…
        </p>
      </div>
    );
  }

  if (!vote) {
    return (
      <div className="page">
        <h1>Vote</h1>
        <p className="news-status error" role="alert">
          {error || "Vote not found"}
        </p>
        <Link to="/votes">← All votes</Link>
      </div>
    );
  }

  const total = Math.max(vote.totalBallots, 1);

  return (
    <div className="page vote-detail-page">
      <p className="news-breadcrumb">
        <Link to="/votes">Public votes</Link>
        <span aria-hidden> / </span>
        <span>{vote.title}</span>
      </p>
      <h1>{vote.title}</h1>
      <p>{vote.summary}</p>
      <p className="note">
        Status: {vote.status} · Opened by {vote.createdBy} ·{" "}
        {vote.totalBallots} ballot{vote.totalBallots === 1 ? "" : "s"}
      </p>

      <ul className="vote-tally">
        {vote.options.map((opt) => (
          <li key={opt.id}>
            <div className="vote-tally-row">
              <strong>{opt.label}</strong>
              <span>
                {opt.votes} ({Math.round((opt.votes / total) * 100)}%)
              </span>
            </div>
            <div className="vote-bar" aria-hidden>
              <span style={{ width: `${(opt.votes / total) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>

      {error ? (
        <p className="news-status error" role="alert">
          {error}
        </p>
      ) : null}

      {citizen?.status === "approved" ? (
        <form className="citizen-form" onSubmit={onVote}>
          <h2>{vote.myOptionId ? "Change your ballot" : "Cast your ballot"}</h2>
          {vote.options.map((opt) => (
            <label key={opt.id} className="vote-option">
              <input
                type="radio"
                name="option"
                value={opt.id}
                checked={optionId === opt.id}
                onChange={() => setOptionId(opt.id)}
              />
              {opt.label}
            </label>
          ))}
          <button className="btn btn-crimson" type="submit" disabled={busy || !optionId}>
            {busy ? "Recording…" : "Submit ballot"}
          </button>
        </form>
      ) : citizen ? (
        <p className="note">
          Your citizenship application is awaiting approval.{" "}
          <Link to="/citizenship">Check status</Link>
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
