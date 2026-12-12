import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CITIZEN_AUTH_EVENT,
  fetchCitizenSession,
  type Citizen,
} from "../lib/citizenAuth";

export function CitizenshipPage({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  const [citizen, setCitizen] = useState<Citizen | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      fetchCitizenSession().then((session) => {
        if (!cancelled) {
          setCitizen(session.authenticated ? session.citizen || null : null);
          setLoading(false);
        }
      });
    };
    refresh();
    window.addEventListener(CITIZEN_AUTH_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(CITIZEN_AUTH_EVENT, refresh);
    };
  }, []);

  return (
    <div className="page">
      <h1>{title || "Citizenship"}</h1>
      <p>{body}</p>

      {loading ? (
        <p className="news-status" role="status">
          Checking your application…
        </p>
      ) : null}

      {!loading && citizen?.status === "pending" ? (
        <p className="news-status" role="status">
          Signed in as <strong>{citizen.displayName}</strong>. Your application
          is awaiting admin approval. You will be able to vote and use chat once
          approved.
        </p>
      ) : null}

      {!loading && citizen?.status === "approved" ? (
        <p className="news-status" role="status">
          Welcome, <strong>{citizen.displayName}</strong>. Your citizenship is
          approved — you may cast ballots and use the Imperial chat.
        </p>
      ) : null}

      {!loading && !citizen ? (
        <p className="institution-back">
          <Link className="btn btn-crimson" to="/register">
            Apply for citizenship
          </Link>{" "}
          <Link className="btn btn-cream" to="/login">
            Sign in
          </Link>
        </p>
      ) : null}

      <p>
        <Link to="/">← Back home</Link>
      </p>
    </div>
  );
}
