import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CITIZEN_AUTH_EVENT,
  fetchCitizenSession,
  type Citizen,
} from "../lib/citizenAuth";

type ChatMessage = {
  id: string;
  username: string;
  body: string;
  createdAt: string;
  staffRole?: "admin" | "developer";
};

function StaffTag({ role }: { role?: "admin" | "developer" }) {
  if (role === "developer") {
    return <span className="chat-tag chat-tag-developer">Developer</span>;
  }
  if (role === "admin") {
    return <span className="chat-tag chat-tag-admin">Admin</span>;
  }
  return null;
}

export function ChatPage() {
  const [citizen, setCitizen] = useState<Citizen | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
    if (!citizen || citizen.status !== "approved") {
      setLoading(false);
      setMessages([]);
      return;
    }
    let cancelled = false;
    const load = () => {
      fetch("/api/chat", { credentials: "same-origin", cache: "no-store" })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Could not load chat");
          if (!cancelled) {
            setMessages(data.messages || []);
            setError(null);
          }
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };
    load();
    const timer = window.setInterval(load, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [citizen]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!citizen || !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not post");
      setMessages(data.messages || []);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post");
    } finally {
      setBusy(false);
    }
  }

  if (!citizen) {
    return (
      <div className="page">
        <h1>Imperial chat</h1>
        <p>
          Approved citizens may enter the chat room. Apply for citizenship, then
          sign in once an administrator has approved you.
        </p>
        <p className="institution-back">
          <Link className="btn btn-crimson" to="/login">
            Sign in
          </Link>{" "}
          <Link className="btn btn-cream" to="/register">
            Apply
          </Link>
        </p>
      </div>
    );
  }

  if (citizen.status !== "approved") {
    return (
      <div className="page">
        <h1>Imperial chat</h1>
        <p>
          Signed in as <strong>{citizen.displayName}</strong>, but your
          citizenship application is still awaiting approval.
        </p>
        <p className="institution-back">
          <Link className="btn btn-cream" to="/citizenship">
            View application status
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="page chat-page">
      <h1>Imperial chat</h1>
      <p className="institution-blurb">
        Signed in as <strong>{citizen.displayName}</strong>
        {citizen.staffRole === "developer" ? (
          <>
            {" "}
            <span className="chat-tag chat-tag-developer">Developer</span>
          </>
        ) : citizen.staffRole === "admin" ? (
          <>
            {" "}
            <span className="chat-tag chat-tag-admin">Admin</span>
          </>
        ) : null}
        . Messages refresh every few seconds.
      </p>
      {loading ? (
        <p className="news-status" role="status">
          Loading messages…
        </p>
      ) : null}
      {error ? (
        <p className="news-status error" role="alert">
          {error}
        </p>
      ) : null}
      <ul className="chat-log" aria-live="polite">
        {messages.length === 0 ? (
          <li className="note">No messages yet — start the conversation.</li>
        ) : (
          messages.map((msg) => (
            <li key={msg.id} className="chat-line">
              <strong>{msg.username}</strong>
              <StaffTag role={msg.staffRole} />
              <span className="chat-time">
                {new Date(msg.createdAt).toLocaleString()}
              </span>
              <p>{msg.body}</p>
            </li>
          ))
        )}
      </ul>
      <form className="chat-compose" onSubmit={onSubmit}>
        <label htmlFor="chat-body" className="sr-only">
          Message
        </label>
        <input
          id="chat-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          placeholder="Write to the chamber…"
          required
        />
        <button className="btn btn-crimson" type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send"}
        </button>
      </form>
    </div>
  );
}
