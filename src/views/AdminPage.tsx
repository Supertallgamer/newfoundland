import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ADMIN_PAGE_CHOICES,
  type EditablePage,
  type SiteContent,
} from "../data/defaultContent";
import {
  fetchAdminSession,
  loginAdmin,
  logoutAdmin,
  type AdminSession,
} from "../lib/adminAuth";
import { resetContent } from "../lib/contentStore";

export function AdminPage({
  content,
  onChange,
}: {
  content: SiteContent;
  onChange: (next: SiteContent) => void;
}) {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [draft, setDraft] = useState(content);
  const [selectedPage, setSelectedPage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const authed = Boolean(session?.authenticated);
  const choice = ADMIN_PAGE_CHOICES.find((item) => item.id === selectedPage);

  useEffect(() => {
    setDraft(content);
  }, [content]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminSession().then((next) => {
      if (!cancelled) setSession(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Push edits to the live site immediately — no manual refresh needed. */
  function apply(next: SiteContent) {
    setDraft(next);
    onChange(next);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1200);
  }

  function patchHome(patch: Partial<SiteContent>) {
    apply({ ...draft, ...patch });
  }

  function updatePage(id: string, patch: Partial<EditablePage>) {
    const current = draft.pages[id] || { title: "", blurb: "", body: "" };
    apply({
      ...draft,
      pages: {
        ...draft.pages,
        [id]: { ...current, ...patch },
      },
    });
  }

  async function login(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await loginAdmin(username, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSession({
      authenticated: true,
      configured: true,
      username: result.username,
    });
    setPassword("");
    setUsername("");
    setDraft(content);
    setSelectedPage(null);
  }

  async function logout() {
    await logoutAdmin();
    setSession({ authenticated: false, configured: session?.configured ?? true });
    setPassword("");
    setUsername("");
    setSelectedPage(null);
  }

  function save(e: FormEvent) {
    e.preventDefault();
    apply(draft);
  }

  if (!session) {
    return (
      <div className="admin">
        <h1>Admin</h1>
        <p className="note">Checking staff session…</p>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="admin">
        <h1>Admin</h1>
        <p className="note">
          Staff login. Use your door code as the password. Username is only
          enforced when an admin username secret is configured.
        </p>
        {session.configured === false ? (
          <p className="error">
            Admin is not configured on this host. Set staff credentials in the
            host secrets before signing in.
          </p>
        ) : null}
        <form onSubmit={login}>
          <div className="field">
            <label htmlFor="admin-user">Username</label>
            <input
              id="admin-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="admin-pass">Password</label>
            <input
              id="admin-pass"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error ? <p className="error">{error}</p> : null}
          <button className="btn btn-crimson" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p style={{ marginTop: "1.5rem" }}>
          <Link to="/">Back to site</Link>
        </p>
      </div>
    );
  }

  if (!selectedPage || !choice) {
    return (
      <div className="admin">
        <h1>Admin</h1>
        <p className="note">
          Signed in
          {session.username ? (
            <>
              {" "}
              as <strong>{session.username}</strong>
            </>
          ) : null}
          . Choose a page to edit. Changes apply to the live site as you type.
        </p>
        <div className="admin-page-picker" role="list">
          {ADMIN_PAGE_CHOICES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="admin-page-choice"
              role="listitem"
              onClick={() => setSelectedPage(item.id)}
            >
              <strong>{item.label}</strong>
              <span>
                {item.kind === "home" ? "Site-wide settings" : "Page copy"}
              </span>
            </button>
          ))}
        </div>
        <div className="admin-actions">
          <button className="btn btn-cream" type="button" onClick={logout}>
            Sign out
          </button>
          <Link className="btn btn-cream" to="/">
            View site
          </Link>
        </div>
      </div>
    );
  }

  const pageDraft =
    draft.pages[selectedPage] || { title: "", blurb: "", body: "" };

  return (
    <div className="admin">
      <button
        type="button"
        className="admin-back-pages"
        onClick={() => setSelectedPage(null)}
      >
        ← All pages
      </button>
      <h1>Edit: {choice.label}</h1>
      <p className="note">
        Signed in
        {session.username ? (
          <>
            {" "}
            as <strong>{session.username}</strong>
          </>
        ) : null}
        . Edits apply instantly — no refresh needed.
      </p>
      <form onSubmit={save}>
        {choice.kind === "home" ? (
          <>
            <div className="field">
              <label htmlFor="siteTitle">Site title</label>
              <input
                id="siteTitle"
                value={draft.siteTitle}
                onChange={(e) => patchHome({ siteTitle: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="tagline">Hero tagline</label>
              <input
                id="tagline"
                value={draft.tagline}
                onChange={(e) => patchHome({ tagline: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="motto">Motto banner</label>
              <input
                id="motto"
                value={draft.motto}
                onChange={(e) => patchHome({ motto: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="coa">Coat of arms URL</label>
              <input
                id="coa"
                value={draft.coatOfArmsUrl}
                onChange={(e) => patchHome({ coatOfArmsUrl: e.target.value })}
                placeholder="https://i.ibb.co/... or /assets/coat-of-arms.png"
              />
              <p className="note">
                imgbb links work (use the direct <code>i.ibb.co</code> image URL).
              </p>
            </div>
            <div className="field">
              <label htmlFor="portrait">King state portrait URL</label>
              <input
                id="portrait"
                value={draft.kingPortraitUrl}
                onChange={(e) => patchHome({ kingPortraitUrl: e.target.value })}
                placeholder="https://i.ibb.co/... (shown on The Crown page)"
              />
            </div>
            <div className="field">
              <label htmlFor="yt">YouTube URL</label>
              <input
                id="yt"
                value={draft.youtubeUrl}
                onChange={(e) => patchHome({ youtubeUrl: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="dc">Discord URL</label>
              <input
                id="dc"
                value={draft.discordUrl}
                onChange={(e) => patchHome({ discordUrl: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="wiki">Wiki URL</label>
              <input
                id="wiki"
                value={draft.wikiUrl}
                onChange={(e) => patchHome({ wikiUrl: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="country">Parlamentum country URL</label>
              <input
                id="country"
                value={draft.countryUrl}
                onChange={(e) => patchHome({ countryUrl: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="ptitle">Proclamation title</label>
              <input
                id="ptitle"
                value={draft.proclamationTitle}
                onChange={(e) =>
                  patchHome({ proclamationTitle: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="pbody">Proclamation body</label>
              <textarea
                id="pbody"
                value={draft.proclamationBody}
                onChange={(e) =>
                  patchHome({ proclamationBody: e.target.value })
                }
              />
            </div>
          </>
        ) : (
          <>
            <div className="field">
              <label htmlFor="page-title">Page title</label>
              <input
                id="page-title"
                value={pageDraft.title}
                onChange={(e) =>
                  updatePage(selectedPage, { title: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="page-blurb">Subtitle / blurb</label>
              <input
                id="page-blurb"
                value={pageDraft.blurb}
                onChange={(e) =>
                  updatePage(selectedPage, { blurb: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="page-body">Page body</label>
              <textarea
                id="page-body"
                value={pageDraft.body}
                onChange={(e) =>
                  updatePage(selectedPage, { body: e.target.value })
                }
              />
            </div>
          </>
        )}

        <div className="admin-actions">
          <button className="btn btn-crimson" type="submit">
            Confirm applied
          </button>
          <button
            className="btn btn-cream"
            type="button"
            onClick={() => setSelectedPage(null)}
          >
            Choose another page
          </button>
          <button
            className="btn btn-cream"
            type="button"
            onClick={() => {
              const next = resetContent();
              apply(next);
            }}
          >
            Reset all to defaults
          </button>
          <button className="btn btn-cream" type="button" onClick={logout}>
            Sign out
          </button>
          <Link className="btn btn-cream" to="/">
            View site
          </Link>
        </div>
        {saved ? <p className="note">Applied to the live site.</p> : null}
      </form>
    </div>
  );
}
