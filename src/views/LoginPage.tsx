import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loginCitizen } from "../lib/citizenAuth";

export function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await loginCitizen(username, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    navigate(
      result.citizen.status === "approved" ? "/votes" : "/citizenship",
    );
  }

  return (
    <div className="page citizen-auth-page">
      <h1>Citizen sign in</h1>
      <p className="institution-blurb">
        Sign in to check your application, and — once approved — to vote and use
        chat. Your session stays signed in when you close the browser. Staff may
        use the same admin username and door code here; that also opens the
        Admin shortcut.
      </p>
      <form className="citizen-form" onSubmit={onSubmit}>
        <label htmlFor="login-user">Username</label>
        <input
          id="login-user"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          required
        />
        <label htmlFor="login-pass">Password</label>
        <input
          id="login-pass"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        {error ? (
          <p className="news-status error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-crimson" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="note">
        New here? <Link to="/register">Apply for citizenship</Link>
      </p>
    </div>
  );
}
