import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { registerCitizen } from "../lib/citizenAuth";

export function RegisterPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await registerCitizen({
      username,
      password,
      displayName,
      note,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    navigate("/citizenship");
  }

  return (
    <div className="page citizen-auth-page">
      <h1>Apply for citizenship</h1>
      <p className="institution-blurb">
        Submit an application to become a Dominion citizen. Once an
        administrator approves you, you may cast ballots on public referenda and
        use the citizen chat.
      </p>
      <form className="citizen-form" onSubmit={onSubmit}>
        <label htmlFor="reg-user">Username</label>
        <input
          id="reg-user"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          required
        />
        <label htmlFor="reg-name">Display name</label>
        <input
          id="reg-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          autoComplete="nickname"
          required
        />
        <label htmlFor="reg-pass">Password</label>
        <input
          id="reg-pass"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
          minLength={6}
        />
        <label htmlFor="reg-note">Why do you seek citizenship? (optional)</label>
        <textarea
          id="reg-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          maxLength={500}
        />
        {error ? (
          <p className="news-status error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-crimson" type="submit" disabled={busy}>
          {busy ? "Submitting…" : "Submit application"}
        </button>
      </form>
      <p className="note">
        Already applied? <Link to="/login">Sign in</Link> to check your status.
      </p>
    </div>
  );
}
