import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { sql } from "./db.mjs";
import { isPublishedHost } from "./hostEnv.mjs";

const CITIZEN_COOKIE = "nfld_citizen_session";
/** Persist across browser restarts; sliding refresh extends this on each visit. */
const SESSION_DAYS = 180;
const MAX_CHAT = 80;
const MAX_CHAT_LEN = 500;
const MAX_VOTE_OPTIONS = 6;

function id(prefix) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const derived = scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || "").split(":");
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 32).toString("hex");
  try {
    return timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  } catch {
    return false;
  }
}

function sessionToken() {
  return randomBytes(24).toString("base64url");
}

function cookieSecureFlag(requestLike) {
  const headers = requestLike?.headers;
  const get = (name) => {
    if (!headers) return "";
    if (typeof headers.get === "function") return headers.get(name) || "";
    return headers[name] || headers[name.toLowerCase()] || "";
  };
  const proto = String(get("x-forwarded-proto") || "").toLowerCase();
  if (proto.includes("https")) return "; Secure";
  // Published hosts are HTTPS even when the hop to the app is plain.
  if (isPublishedHost()) return "; Secure";
  return "";
}

function cookieExpiryDate(maxAgeSec) {
  return new Date(Date.now() + maxAgeSec * 1000).toUTCString();
}

export function citizenCookieHeader(token, requestLike) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  return `${CITIZEN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}; Expires=${cookieExpiryDate(maxAge)}${cookieSecureFlag(requestLike)}`;
}

export function clearCitizenCookieHeader(requestLike) {
  return `${CITIZEN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${cookieSecureFlag(requestLike)}`;
}

export function parseCitizenCookie(cookieHeader) {
  const raw = String(cookieHeader || "");
  const match = raw.match(new RegExp(`(?:^|;\\s*)${CITIZEN_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

function mapCitizen(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    status: row.status || "pending",
  };
}

export async function registerCitizen({
  username,
  password,
  displayName,
  note,
}) {
  const user = String(username || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-.]/g, "");
  const name = String(displayName || username || "").trim().slice(0, 40);
  const pass = String(password || "");
  const applicationNote = String(note || "").trim().slice(0, 500);
  if (user.length < 3 || user.length > 24) {
    throw new Error("Username must be 3–24 letters, numbers, _ . or -");
  }
  if (pass.length < 6 || pass.length > 72) {
    throw new Error("Password must be 6–72 characters");
  }
  if (!name) throw new Error("Display name required");

  const existing = await sql(
    `select id from citizens where lower(username) = lower($1) limit 1`,
    [user],
  );
  if (existing[0]) throw new Error("That username is already taken");

  const citizenId = id("cit");
  await sql(
    `insert into citizens (id, username, password_hash, display_name, status, application_note)
     values ($1, $2, $3, $4, 'pending', $5)`,
    [citizenId, user, hashPassword(pass), name, applicationNote],
  );
  return {
    id: citizenId,
    username: user,
    displayName: name,
    status: "pending",
  };
}

export async function createSessionForCitizenId(citizenId) {
  const rows = await sql(
    `select id, username, display_name, status from citizens where id = $1 limit 1`,
    [citizenId],
  );
  const row = rows[0];
  if (!row) throw new Error("Citizen not found");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const existing = await sql(
    `select token from citizen_sessions
     where citizen_id = $1 and expires_at > now()
     order by expires_at desc
     limit 1`,
    [citizenId],
  );
  if (existing[0]?.token) {
    await sql(
      `update citizen_sessions set expires_at = $2 where token = $1`,
      [existing[0].token, expires.toISOString()],
    );
    return { token: existing[0].token, citizen: mapCitizen(row) };
  }
  const token = sessionToken();
  await sql(
    `insert into citizen_sessions (token, citizen_id, expires_at)
     values ($1, $2, $3)`,
    [token, row.id, expires.toISOString()],
  );
  return { token, citizen: mapCitizen(row) };
}

/** Create or promote an approved citizen row for a staff username. */
export async function ensureApprovedStaffCitizen(username) {
  const user = String(username || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-.]/g, "");
  if (user.length < 3 || user.length > 24) {
    throw new Error("Staff username is invalid for citizenship");
  }
  const existing = await sql(
    `select id, username, display_name, status from citizens
     where lower(username) = lower($1) limit 1`,
    [user],
  );
  const preferredDisplay =
    user === "supertallgamer" ? "Supertallgamer" : user;
  if (existing[0]) {
    if (existing[0].status !== "approved") {
      await sql(`update citizens set status = 'approved' where id = $1`, [
        existing[0].id,
      ]);
      existing[0].status = "approved";
    }
    if (
      user === "supertallgamer" &&
      existing[0].display_name !== preferredDisplay
    ) {
      await sql(`update citizens set display_name = $2 where id = $1`, [
        existing[0].id,
        preferredDisplay,
      ]);
      existing[0].display_name = preferredDisplay;
    }
    return mapCitizen(existing[0]);
  }
  const citizenId = id("cit");
  const display = preferredDisplay;
  // Random hash — staff sign in through admin credentials, not this password.
  await sql(
    `insert into citizens (id, username, password_hash, display_name, status, application_note)
     values ($1, $2, $3, $4, 'approved', $5)`,
    [
      citizenId,
      user,
      hashPassword(randomBytes(24).toString("base64url")),
      display,
      "Staff account (admin bridge)",
    ],
  );
  return {
    id: citizenId,
    username: user,
    displayName: display,
    status: "approved",
  };
}

export async function loginCitizen({ username, password }) {
  const user = String(username || "").trim().toLowerCase();
  const pass = String(password || "");
  const rows = await sql(
    `select id, username, password_hash, display_name, status from citizens
     where lower(username) = lower($1) limit 1`,
    [user],
  );
  const row = rows[0];
  if (!row || !verifyPassword(pass, row.password_hash)) {
    throw new Error("Wrong username or password");
  }
  if (row.status === "rejected") {
    throw new Error("This citizenship application was declined.");
  }
  return createSessionForCitizenId(row.id);
}

export async function logoutCitizen(token) {
  if (!token) return;
  await sql(`delete from citizen_sessions where token = $1`, [token]);
}

export async function citizenFromToken(token) {
  if (!token) return null;
  const rows = await sql(
    `select c.id, c.username, c.display_name, c.status
     from citizen_sessions s
     join citizens c on c.id = s.citizen_id
     where s.token = $1 and s.expires_at > now()
     limit 1`,
    [token],
  );
  const row = rows[0];
  if (!row) return null;
  if (row.status === "rejected") return null;
  return mapCitizen(row);
}

/** Extend cookie + DB expiry so closing the browser does not log the citizen out. */
export async function touchCitizenSession(token) {
  if (!token) return null;
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql(
    `update citizen_sessions set expires_at = $2
     where token = $1 and expires_at > now()`,
    [token, expires.toISOString()],
  );
  return citizenFromToken(token);
}

export async function listCitizenApplications(status = "pending") {
  const wanted = String(status || "pending").toLowerCase();
  const allowed = new Set(["pending", "approved", "rejected", "all"]);
  if (!allowed.has(wanted)) {
    throw new Error("Invalid status filter");
  }
  const rows =
    wanted === "all"
      ? await sql(
          `select id, username, display_name, status, application_note, created_at
           from citizens
           order by created_at desc`,
        )
      : await sql(
          `select id, username, display_name, status, application_note, created_at
           from citizens
           where status = $1
           order by created_at asc`,
          [wanted],
        );
  return rows.map((row) => ({
    ...mapCitizen(row),
    note: row.application_note || "",
    createdAt: row.created_at,
  }));
}

export async function setCitizenStatus(citizenId, status) {
  const next = String(status || "").toLowerCase();
  if (!["pending", "approved", "rejected"].includes(next)) {
    throw new Error("Status must be pending, approved, or rejected");
  }
  const rows = await sql(
    `update citizens set status = $2
     where id = $1
     returning id, username, display_name, status, application_note, created_at`,
    [citizenId, next],
  );
  const row = rows[0];
  if (!row) throw new Error("Application not found");
  if (next === "rejected") {
    await sql(`delete from citizen_sessions where citizen_id = $1`, [citizenId]);
  }
  return {
    ...mapCitizen(row),
    note: row.application_note || "",
    createdAt: row.created_at,
  };
}

export async function listChatMessages(limit = 60) {
  const n = Math.min(Math.max(Number(limit) || 60, 1), 100);
  const rows = await sql(
    `select m.id, m.username, m.body, m.created_at, c.username as account_username
     from chat_messages m
     left join citizens c on c.id = m.citizen_id
     order by m.created_at desc
     limit $1`,
    [n],
  );
  return rows
    .map((r) => ({
      id: r.id,
      username: r.username,
      accountUsername: r.account_username || "",
      body: r.body,
      createdAt: r.created_at,
    }))
    .reverse();
}

export async function postChatMessage(citizen, body) {
  if (citizen.status !== "approved") {
    throw new Error("Citizenship must be approved before using chat.");
  }
  const text = String(body || "").trim().slice(0, MAX_CHAT_LEN);
  if (!text) throw new Error("Message cannot be empty");
  const messageId = id("msg");
  await sql(
    `insert into chat_messages (id, citizen_id, username, body)
     values ($1, $2, $3, $4)`,
    [messageId, citizen.id, citizen.displayName || citizen.username, text],
  );
  // Keep the room tidy (drop oldest beyond the cap).
  await sql(
    `delete from chat_messages
     where created_at < (
       select created_at from chat_messages
       order by created_at desc
       offset $1
       limit 1
     )`,
    [MAX_CHAT],
  ).catch(() => undefined);
  return { id: messageId };
}

export async function listVotes() {
  const votes = await sql(
    `select id, title, summary, status, created_by, created_at, closes_at
     from votes
     order by created_at desc`,
  );
  const out = [];
  for (const v of votes) {
    const tallies = await sql(
      `select o.id, o.label, o.sort_order,
              count(b.citizen_id)::int as votes
       from vote_options o
       left join vote_ballots b on b.option_id = o.id
       where o.vote_id = $1
       group by o.id, o.label, o.sort_order
       order by o.sort_order, o.label`,
      [v.id],
    );
    out.push({
      id: v.id,
      title: v.title,
      summary: v.summary,
      status: v.status,
      createdBy: v.created_by,
      createdAt: v.created_at,
      closesAt: v.closes_at,
      options: tallies.map((o) => ({
        id: o.id,
        label: o.label,
        votes: o.votes,
      })),
      totalBallots: tallies.reduce((sum, o) => sum + o.votes, 0),
    });
  }
  return out;
}

export async function getVote(voteId, citizenId = null) {
  const rows = await sql(
    `select id, title, summary, status, created_by, created_at, closes_at
     from votes where id = $1 limit 1`,
    [voteId],
  );
  const v = rows[0];
  if (!v) return null;
  const tallies = await sql(
    `select o.id, o.label, o.sort_order,
            count(b.citizen_id)::int as votes
     from vote_options o
     left join vote_ballots b on b.option_id = o.id
     where o.vote_id = $1
     group by o.id, o.label, o.sort_order
     order by o.sort_order, o.label`,
    [voteId],
  );
  let myOptionId = null;
  if (citizenId) {
    const mine = await sql(
      `select option_id from vote_ballots
       where vote_id = $1 and citizen_id = $2 limit 1`,
      [voteId, citizenId],
    );
    myOptionId = mine[0]?.option_id || null;
  }
  return {
    id: v.id,
    title: v.title,
    summary: v.summary,
    status: v.status,
    createdBy: v.created_by,
    createdAt: v.created_at,
    closesAt: v.closes_at,
    options: tallies.map((o) => ({
      id: o.id,
      label: o.label,
      votes: o.votes,
    })),
    totalBallots: tallies.reduce((sum, o) => sum + o.votes, 0),
    myOptionId,
  };
}

export async function createVote({ title, summary, options, createdBy, closesAt }) {
  const t = String(title || "").trim().slice(0, 120);
  const s = String(summary || "").trim().slice(0, 800);
  const opts = (Array.isArray(options) ? options : [])
    .map((o) => String(o || "").trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, MAX_VOTE_OPTIONS);
  if (!t) throw new Error("Title required");
  if (opts.length < 2) throw new Error("Add at least two options");
  const voteId = id("vote");
  await sql(
    `insert into votes (id, title, summary, status, created_by, closes_at)
     values ($1, $2, $3, 'open', $4, $5)`,
    [voteId, t, s, createdBy, closesAt || null],
  );
  let i = 0;
  for (const label of opts) {
    await sql(
      `insert into vote_options (id, vote_id, label, sort_order)
       values ($1, $2, $3, $4)`,
      [id("opt"), voteId, label, i++],
    );
  }
  return getVote(voteId);
}

export async function castBallot(voteId, citizenId, optionId) {
  const rows = await sql(
    `select status from citizens where id = $1 limit 1`,
    [citizenId],
  );
  if (!rows[0] || rows[0].status !== "approved") {
    throw new Error("Only approved citizens may cast ballots.");
  }
  const vote = await getVote(voteId);
  if (!vote) throw new Error("Vote not found");
  if (vote.status !== "open") throw new Error("This vote is closed");
  if (vote.closesAt && new Date(vote.closesAt).getTime() < Date.now()) {
    throw new Error("This vote has closed");
  }
  const ok = vote.options.some((o) => o.id === optionId);
  if (!ok) throw new Error("Invalid option");
  await sql(
    `insert into vote_ballots (vote_id, citizen_id, option_id)
     values ($1, $2, $3)
     on conflict (vote_id, citizen_id)
     do update set option_id = excluded.option_id, created_at = now()`,
    [voteId, citizenId, optionId],
  );
  return getVote(voteId, citizenId);
}

/** Remove auto-seeded demo votes so only admin-published questions remain. */
export async function purgeSeedVotes() {
  await sql(
    `delete from votes
     where created_by in ('Crown Office', 'Colonial Office')`,
  );
}

export async function setVoteStatus(voteId, status) {
  const next = String(status || "").toLowerCase();
  if (!["open", "closed"].includes(next)) {
    throw new Error("Status must be open or closed");
  }
  const rows = await sql(
    `update votes set status = $2 where id = $1
     returning id`,
    [voteId, next],
  );
  if (!rows[0]) throw new Error("Vote not found");
  return getVote(voteId);
}

export async function deleteVote(voteId) {
  const rows = await sql(`select id from votes where id = $1 limit 1`, [voteId]);
  if (!rows[0]) throw new Error("Vote not found");
  await sql(`delete from vote_ballots where vote_id = $1`, [voteId]);
  await sql(`delete from vote_options where vote_id = $1`, [voteId]);
  await sql(`delete from votes where id = $1`, [voteId]);
  return { ok: true, id: voteId };
}

// Silence unused import warning for createHash if tree-shaken oddly
void createHash;
