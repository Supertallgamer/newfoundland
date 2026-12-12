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
  const [voteTitle, setVoteTitle] = useState("");
  const [voteSummary, setVoteSummary] = useState("");
  const [voteOptionsText, setVoteOptionsText] = useState("Aye\nNay");
  const [voteBusy, setVoteBusy] = useState(false);
  const [voteMessage, setVoteMessage] = useState<string | null>(null);
  const [managedVotes, setManagedVotes] = useState<
    Array<{
      id: string;
      title: string;
      status: string;
      totalBallots: number;
      createdBy: string;
    }>
  >([]);
  const [votesLoading, setVotesLoading] = useState(false);
  const [applications, setApplications] = useState<
    Array<{
      id: string;
      username: string;
      displayName: string;
      status: string;
      note: string;
      createdAt: string;
    }>
  >([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsFilter, setAppsFilter] = useState<"pending" | "all">("pending");

  const authed = Boolean(session?.authenticated);
  const choice = ADMIN_PAGE_CHOICES.find((item) => item.id === selectedPage);

  async function loadApplications(filter: "pending" | "all" = appsFilter) {
    setAppsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/citizens?status=${filter}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load applications");
      setApplications(data.citizens || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load applications");
    } finally {
      setAppsLoading(false);
    }
  }

  async function setApplicationStatus(
    id: string,
    status: "approved" | "rejected" | "pending",
  ) {
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/citizens/${encodeURIComponent(id)}/status`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update application");
      await loadApplications(appsFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update application");
    }
  }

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

  useEffect(() => {
    if (selectedPage !== "citizens" || !authed) return;
    void loadApplications(appsFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load when opening the panel
  }, [selectedPage, authed]);

  useEffect(() => {
    if (selectedPage !== "votes" || !authed) return;
    void loadManagedVotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load when opening the panel
  }, [selectedPage, authed]);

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

  async function loadManagedVotes() {
    setVotesLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/votes", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load votes");
      setManagedVotes(data.votes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load votes");
    } finally {
      setVotesLoading(false);
    }
  }

  async function publishVote(e: FormEvent) {
    e.preventDefault();
    setVoteBusy(true);
    setVoteMessage(null);
    setError(null);
    const options = voteOptionsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    try {
      const res = await fetch("/api/votes", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: voteTitle,
          summary: voteSummary,
          options,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        vote?: { title?: string };
      };
      if (!res.ok) throw new Error(data.error || "Could not publish vote");
      setVoteTitle("");
      setVoteSummary("");
      setVoteOptionsText("Aye\nNay");
      setVoteMessage(
        data.vote?.title
          ? `Published “${data.vote.title}” on Public votes.`
          : "Vote published.",
      );
      await loadManagedVotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish vote");
    } finally {
      setVoteBusy(false);
    }
  }

  async function setManagedVoteStatus(id: string, status: "open" | "closed") {
    setError(null);
    setVoteMessage(null);
    try {
      const res = await fetch(
        `/api/votes/${encodeURIComponent(id)}/status`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update vote");
      setVoteMessage(
        status === "closed" ? "Vote closed." : "Vote reopened.",
      );
      await loadManagedVotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update vote");
    }
  }

  async function removeManagedVote(id: string, title: string) {
    if (!window.confirm(`Delete vote “${title}”? Ballots will be removed.`)) {
      return;
    }
    setError(null);
    setVoteMessage(null);
    try {
      const res = await fetch(`/api/votes/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not delete vote");
      setVoteMessage("Vote deleted.");
      await loadManagedVotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete vote");
    }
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
                {item.kind === "home"
                  ? "Site-wide settings"
                  : item.kind === "votes"
                    ? "Open referenda for citizens"
                    : item.kind === "citizens"
                      ? "Approve or decline applicants"
                      : "Page copy"}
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

  if (choice.kind === "citizens") {
    return (
      <div className="admin">
        <button
          type="button"
          className="admin-back-pages"
          onClick={() => {
            setSelectedPage(null);
            setError(null);
          }}
        >
          ← All pages
        </button>
        <h1>Citizenship applications</h1>
        <p className="note">
          Citizens apply on the public site. Approve them here before they can
          vote or use chat.
        </p>
        <div className="admin-actions">
          <button
            className="btn btn-cream"
            type="button"
            onClick={() => {
              setAppsFilter("pending");
              void loadApplications("pending");
            }}
          >
            Pending
          </button>
          <button
            className="btn btn-cream"
            type="button"
            onClick={() => {
              setAppsFilter("all");
              void loadApplications("all");
            }}
          >
            All
          </button>
          <button
            className="btn btn-cream"
            type="button"
            onClick={() => void loadApplications(appsFilter)}
          >
            Refresh
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {appsLoading ? <p className="note">Loading applications…</p> : null}
        {!appsLoading && applications.length === 0 ? (
          <p className="note">No applications in this list.</p>
        ) : null}
        <ul className="vote-list">
          {applications.map((app) => (
            <li key={app.id} className="vote-card">
              <strong>
                {app.displayName}{" "}
                <span className="note">(@{app.username})</span>
              </strong>
              <p className="note">
                Status: {app.status}
                {app.createdAt
                  ? ` · Applied ${new Date(app.createdAt).toLocaleString()}`
                  : ""}
              </p>
              {app.note ? <p>{app.note}</p> : null}
              <div className="admin-actions">
                {app.status !== "approved" ? (
                  <button
                    className="btn btn-crimson"
                    type="button"
                    onClick={() => void setApplicationStatus(app.id, "approved")}
                  >
                    Approve
                  </button>
                ) : null}
                {app.status !== "rejected" ? (
                  <button
                    className="btn btn-cream"
                    type="button"
                    onClick={() => void setApplicationStatus(app.id, "rejected")}
                  >
                    Decline
                  </button>
                ) : null}
                {app.status !== "pending" ? (
                  <button
                    className="btn btn-cream"
                    type="button"
                    onClick={() => void setApplicationStatus(app.id, "pending")}
                  >
                    Mark pending
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        <div className="admin-actions">
          <button
            className="btn btn-cream"
            type="button"
            onClick={() => setSelectedPage(null)}
          >
            Choose another page
          </button>
          <button className="btn btn-cream" type="button" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (choice.kind === "votes") {
    return (
      <div className="admin">
        <button
          type="button"
          className="admin-back-pages"
          onClick={() => {
            setSelectedPage(null);
            setVoteMessage(null);
            setError(null);
          }}
        >
          ← All pages
        </button>
        <h1>Public votes</h1>
        <p className="note">
          Publish referenda, then close or delete them here. Citizens cast
          ballots on the <Link to="/votes">Votes</Link> page.
        </p>
        {error ? <p className="error">{error}</p> : null}
        {voteMessage ? <p className="note">{voteMessage}</p> : null}

        <h2>Manage existing votes</h2>
        <div className="admin-actions">
          <button
            className="btn btn-cream"
            type="button"
            onClick={() => void loadManagedVotes()}
          >
            Refresh
          </button>
        </div>
        {votesLoading ? <p className="note">Loading votes…</p> : null}
        {!votesLoading && managedVotes.length === 0 ? (
          <p className="note">No public votes yet.</p>
        ) : null}
        <ul className="vote-list">
          {managedVotes.map((vote) => (
            <li key={vote.id} className="vote-card">
              <strong>{vote.title}</strong>
              <p className="note">
                {vote.status} · {vote.totalBallots} ballot
                {vote.totalBallots === 1 ? "" : "s"} · opened by{" "}
                {vote.createdBy}
              </p>
              <div className="admin-actions">
                <Link className="btn btn-cream" to={`/votes/${vote.id}`}>
                  Open
                </Link>
                {vote.status === "open" ? (
                  <button
                    className="btn btn-cream"
                    type="button"
                    onClick={() =>
                      void setManagedVoteStatus(vote.id, "closed")
                    }
                  >
                    Close
                  </button>
                ) : (
                  <button
                    className="btn btn-crimson"
                    type="button"
                    onClick={() => void setManagedVoteStatus(vote.id, "open")}
                  >
                    Reopen
                  </button>
                )}
                <button
                  className="btn btn-cream"
                  type="button"
                  onClick={() => void removeManagedVote(vote.id, vote.title)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>

        <h2>Publish a new vote</h2>
        <form className="citizen-form" onSubmit={publishVote}>
          <div className="field">
            <label htmlFor="admin-vote-title">Question title</label>
            <input
              id="admin-vote-title"
              value={voteTitle}
              onChange={(e) => setVoteTitle(e.target.value)}
              required
              maxLength={120}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-vote-summary">Summary</label>
            <textarea
              id="admin-vote-summary"
              value={voteSummary}
              onChange={(e) => setVoteSummary(e.target.value)}
              rows={3}
              maxLength={800}
            />
          </div>
          <div className="field">
            <label htmlFor="admin-vote-options">Options (one per line)</label>
            <textarea
              id="admin-vote-options"
              value={voteOptionsText}
              onChange={(e) => setVoteOptionsText(e.target.value)}
              rows={4}
              required
            />
          </div>
          <div className="admin-actions">
            <button
              className="btn btn-crimson"
              type="submit"
              disabled={voteBusy}
            >
              {voteBusy ? "Publishing…" : "Publish vote"}
            </button>
            <Link className="btn btn-cream" to="/votes">
              View votes page
            </Link>
            <button
              className="btn btn-cream"
              type="button"
              onClick={() => setSelectedPage(null)}
            >
              Choose another page
            </button>
            <button className="btn btn-cream" type="button" onClick={logout}>
              Sign out
            </button>
          </div>
        </form>
      </div>
    );
  }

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
