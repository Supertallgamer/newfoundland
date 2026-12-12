import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isPublishedHost } from "./hostEnv.mjs";

const COOKIE = "nfld_admin_session";
/** Short-lived admin sessions — no multi-week cookies on a public host. */
const MAX_AGE_MS = 1000 * 60 * 60 * 8; // 8 hours
/** Softer than a hard lockout — staff mistype door codes often. */
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_ATTEMPTS = 12;
const SYNC_COOLDOWN_MS = 60 * 1000;

/** @type {Map<string, number>} username → last sync timestamp */
const lastSyncAt = new Map();

/** @type {Map<string, { count: number, resetAt: number }>} */
const loginAttempts = new Map();

/** Ephemeral local-only secret when ADMIN_SESSION_SECRET is unset (never password-derived). */
let localFallbackSecret = "";

function b64url(input) {
  return Buffer.from(input).toString("base64url");
}

function fromB64url(input) {
  return Buffer.from(input, "base64url").toString("utf8");
}

function normalizeUser(entry) {
  if (!entry?.username || entry?.password == null || entry.password === "") {
    return null;
  }
  return {
    username: String(entry.username).trim(),
    password: String(entry.password),
  };
}

/** Parse ADMIN_USERS JSON: `[{username,password},…]` or `{users:[…]}`. */
function parseUsersJson(raw) {
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed?.users;
    if (!Array.isArray(list)) return [];
    return list.map(normalizeUser).filter(Boolean);
  } catch {
    return [];
  }
}

async function readLocalUsers(root) {
  try {
    const raw = await readFile(resolve(root, ".admin-local.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.users)) {
      return parsed.users.map(normalizeUser).filter(Boolean);
    }
    const single = normalizeUser(parsed);
    return single ? [single] : [];
  } catch {
    /* optional local-only file */
  }
  return [];
}

/**
 * Credentials only from host secrets or a gitignored local file — never shipped
 * in source. Supports one primary pair plus extra users via ADMIN_USERS.
 */
export async function loadAdminCredentials(root = process.cwd()) {
  const collected = [];

  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envPass =
    process.env.ADMIN_DOOR_CODE?.trim() ||
    process.env.ADMIN_PASSWORD?.trim();
  if (envPass) {
    collected.push({
      username: envUser || "admin",
      password: envPass,
    });
  }

  const extra = process.env.ADMIN_USERS?.trim();
  if (extra) collected.push(...parseUsersJson(extra));

  collected.push(...(await readLocalUsers(root)));

  const byName = new Map();
  for (const user of collected) {
    const key = user.username.toLowerCase();
    if (!byName.has(key)) byName.set(key, user);
  }
  const users = [...byName.values()];
  if (!users.length) return null;

  // Legacy single-user fields kept for session helpers that only need “configured”.
  return {
    users,
    username: users[0].username,
    password: users[0].password,
    requireUsername: true,
  };
}

/**
 * Signing secret for admin cookies. Production requires ADMIN_SESSION_SECRET —
 * never fall back to a per-process random value on a multi-instance host.
 */
function sessionSecret(_password) {
  const fromEnv = process.env.ADMIN_SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;

  if (isPublishedHost()) {
    console.error(
      "[admin] ADMIN_SESSION_SECRET is required in production; refusing ephemeral fallback",
    );
    return null;
  }

  // Local/dev only: random process secret (sessions reset on restart).
  if (!localFallbackSecret) {
    localFallbackSecret = randomBytes(32).toString("hex");
    console.warn(
      "[admin] ADMIN_SESSION_SECRET unset; using ephemeral process secret (sessions reset on restart)",
    );
  }
  return localFallbackSecret;
}

export function createSessionToken(username, password) {
  const secret = sessionSecret(password);
  if (!secret) return null;
  const exp = Date.now() + MAX_AGE_MS;
  const body = `${username.trim().toLowerCase()}.${exp}`;
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${b64url(body)}.${sig}`;
}

export function verifySessionToken(token, password) {
  if (!token || !password) return null;
  const secret = sessionSecret(password);
  if (!secret) return null;
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const [bodyB64, sig] = parts;
  let body;
  try {
    body = fromB64url(bodyB64);
  } catch {
    return null;
  }
  const expected = createHmac("sha256", secret)
    .update(body)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [username, expRaw] = body.split(".");
  const exp = Number(expRaw);
  if (!username || !Number.isFinite(exp) || Date.now() > exp) return null;
  return { username };
}

export function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Validate login fields against any configured admin user. */
export function matchAdminLogin(credentials, username, password) {
  const users = credentials?.users?.length
    ? credentials.users
    : credentials?.password
      ? [
          {
            username: credentials.username || "admin",
            password: credentials.password,
          },
        ]
      : [];
  if (!users.length) return { ok: false, username: "" };

  const typedUser = String(username || "").trim().toLowerCase();
  const typedPass = String(password || "");
  if (!typedUser || !typedPass) return { ok: false, username: "" };

  for (const user of users) {
    const userOk = safeEqual(typedUser, user.username.toLowerCase());
    const passOk = safeEqual(typedPass, user.password);
    if (userOk && passOk) {
      return { ok: true, username: user.username.trim().toLowerCase() };
    }
  }
  return { ok: false, username: "" };
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(value);
  }
  return out;
}

function cookieSecureFlag(requestLike) {
  // Always Secure on published / production hosts. Local HTTP may omit it.
  if (isPublishedHost()) return "; Secure";
  const headers = requestLike?.headers;
  const get = (name) => {
    if (!headers) return "";
    if (typeof headers.get === "function") return headers.get(name) || "";
    return headers[name] || headers[name.toLowerCase()] || "";
  };
  const proto = String(get("x-forwarded-proto") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (proto === "https") return "; Secure";
  // Default Secure unless this is an explicit local HTTP hop.
  if (proto === "http") return "";
  return "; Secure";
}

export function sessionCookieHeader(token, requestLike) {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(MAX_AGE_MS / 1000)}${cookieSecureFlag(requestLike)}`;
}

export function clearSessionCookieHeader(requestLike) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecureFlag(requestLike)}`;
}

export { COOKIE };

export async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
}

export function loginRateLimitKey(requestLike) {
  const headers = requestLike?.headers;
  const get = (name) => {
    if (!headers) return "";
    if (typeof headers.get === "function") return headers.get(name) || "";
    return headers[name] || headers[name.toLowerCase()] || "";
  };
  const forwarded = String(get("x-forwarded-for") || "")
    .split(",")[0]
    .trim();
  const ip = forwarded || get("x-real-ip") || "local";
  return ip;
}

export function checkLoginRateLimit(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return { ok: true, remaining: LOGIN_MAX_ATTEMPTS - 1 };
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    return {
      ok: false,
      retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
    };
  }
  entry.count += 1;
  return { ok: true, remaining: LOGIN_MAX_ATTEMPTS - entry.count };
}

export function clearLoginRateLimit(key) {
  loginAttempts.delete(key);
}

const RATE_COOKIE = "nfld_admin_rl";

function rateSigningKey() {
  // Prefer the real session secret; never invent a weak shared default in prod.
  return sessionSecret("") || null;
}

/** Durable rate signal that survives cold starts (signed cookie). */
export function readLoginRateCookie(requestLike) {
  const key = rateSigningKey();
  if (!key) return null;
  const headers = requestLike?.headers;
  const get = (name) => {
    if (!headers) return "";
    if (typeof headers.get === "function") return headers.get(name) || "";
    return headers[name] || headers[name.toLowerCase()] || "";
  };
  const cookies = parseCookies(get("cookie"));
  const raw = cookies[RATE_COOKIE];
  if (!raw) return null;
  const parts = String(raw).split(".");
  if (parts.length !== 2) return null;
  const [bodyB64, sig] = parts;
  let body;
  try {
    body = fromB64url(bodyB64);
  } catch {
    return null;
  }
  const expected = createHmac("sha256", key)
    .update(`rl.${body}`)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [countRaw, resetRaw] = body.split(".");
  const count = Number(countRaw);
  const resetAt = Number(resetRaw);
  if (!Number.isFinite(count) || !Number.isFinite(resetAt)) return null;
  if (Date.now() > resetAt) return null;
  return { count, resetAt };
}

export function loginRateCookieHeader(count, resetAt, requestLike) {
  const key = rateSigningKey();
  if (!key) return "";
  const body = `${count}.${resetAt}`;
  const sig = createHmac("sha256", key)
    .update(`rl.${body}`)
    .digest("base64url");
  const token = `${b64url(body)}.${sig}`;
  const maxAge = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return `${RATE_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${cookieSecureFlag(requestLike)}`;
}

export function clearLoginRateCookieHeader(requestLike) {
  return `${RATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecureFlag(requestLike)}`;
}

/** Memory + signed cookie must both allow the attempt. */
export function enforceLoginRateLimit(requestLike) {
  const key = loginRateLimitKey(requestLike);
  const mem = checkLoginRateLimit(key);
  const cookie = readLoginRateCookie(requestLike);
  const now = Date.now();
  let count = mem.ok === false ? LOGIN_MAX_ATTEMPTS : LOGIN_MAX_ATTEMPTS - (mem.remaining ?? 0);
  let resetAt = now + LOGIN_WINDOW_MS;
  if (cookie) {
    count = Math.max(count, cookie.count + 1);
    resetAt = cookie.resetAt;
  }
  if (!mem.ok || count > LOGIN_MAX_ATTEMPTS) {
    const retryAfterSec = Math.ceil(
      ((cookie && cookie.resetAt > now ? cookie.resetAt : now + LOGIN_WINDOW_MS) -
        now) /
        1000,
    );
    return {
      ok: false,
      retryAfterSec,
      setCookie: loginRateCookieHeader(
        Math.max(count, LOGIN_MAX_ATTEMPTS),
        cookie?.resetAt || now + LOGIN_WINDOW_MS,
        requestLike,
      ),
    };
  }
  loginAttempts.set(key, { count, resetAt });
  return {
    ok: true,
    remaining: LOGIN_MAX_ATTEMPTS - count,
    setCookie: loginRateCookieHeader(count, resetAt, requestLike),
  };
}

export function clearLoginRateLimitAll(key, requestLike) {
  clearLoginRateLimit(key);
  return clearLoginRateCookieHeader(requestLike);
}

/** Enforce a minimum gap between authenticated Parlamentum syncs. */
export function enforceSyncCooldown(username) {
  const key = String(username || "").trim().toLowerCase() || "admin";
  const now = Date.now();
  const prev = lastSyncAt.get(key) || 0;
  const waitMs = SYNC_COOLDOWN_MS - (now - prev);
  if (waitMs > 0) {
    return {
      ok: false,
      retryAfterSec: Math.ceil(waitMs / 1000),
    };
  }
  lastSyncAt.set(key, now);
  return { ok: true };
}

/** Small constant delay so timing oracles / rapid brute force are less useful. */
export function loginFailureDelay() {
  return new Promise((resolve) => setTimeout(resolve, 350));
}

function refuseNodeCrossSiteWrite(req, send) {
  if (req.method === "GET" || req.method === "HEAD") return false;
  const site = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (site === "same-origin" || site === "none") return false;
  send(403, { error: "Cross-site request blocked." });
  return true;
}

export async function handleAdminApi(req, res, root) {
  const url = req.url || "";
  const path = url.split("?")[0];
  if (!path.startsWith("/api/admin")) return false;

  const send = (status, data, extraHeaders = {}) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
    res.end(JSON.stringify(data));
  };

  if (refuseNodeCrossSiteWrite(req, send)) return true;

  const credentials = await loadAdminCredentials(root);
  const cookies = parseCookies(req.headers.cookie);

  if (path === "/api/admin/session" && req.method === "GET") {
    if (!credentials) {
      return send(200, { authenticated: false, configured: false });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) return send(200, { authenticated: false, configured: true });
    return send(200, {
      authenticated: true,
      configured: true,
      username: session.username,
    });
  }

  if (path === "/api/admin/login" && req.method === "POST") {
    if (!credentials) {
      return send(503, {
        error: "Admin is not configured on this host.",
      });
    }
    const rateKey = loginRateLimitKey(req);
    const rate = enforceLoginRateLimit(req);
    if (!rate.ok) {
      return send(
        429,
        {
          error: "Too many login attempts. Try again later.",
          retryAfterSec: rate.retryAfterSec,
        },
        {
          "Retry-After": String(rate.retryAfterSec || 60),
          "Set-Cookie": rate.setCookie,
        },
      );
    }
    const body = await readJsonBody(req);
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    const matched = matchAdminLogin(credentials, username, password);
    if (!matched.ok) {
      await loginFailureDelay();
      return send(
        401,
        { error: "Wrong username or password." },
        { "Set-Cookie": rate.setCookie },
      );
    }
    const clearRl = clearLoginRateLimitAll(rateKey, req);
    const token = createSessionToken(matched.username, credentials.password);
    if (!token) {
      return send(503, {
        error: "Admin session secret is not configured on this host.",
      });
    }
    const cookies = [sessionCookieHeader(token, req), clearRl];
    try {
      const { openStaffCitizenSession } = await import("./staffCitizen.mjs");
      const staff = await openStaffCitizenSession(matched.username, req);
      if (staff?.cookie) cookies.push(staff.cookie);
    } catch (err) {
      console.error("[admin] citizen bridge failed", err);
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (res.appendHeader) {
      for (const cookie of cookies) res.appendHeader("Set-Cookie", cookie);
    } else {
      res.setHeader("Set-Cookie", cookies);
    }
    res.end(
      JSON.stringify({
        ok: true,
        username: matched.username,
      }),
    );
    return true;
  }

  if (path === "/api/admin/logout" && req.method === "POST") {
    const { clearCitizenCookieHeader } = await import("./citizenStore.mjs");
    return send(
      200,
      { ok: true },
      {
        "Set-Cookie": [
          clearSessionCookieHeader(req),
          clearCitizenCookieHeader(req),
        ],
      },
    );
  }

  if (path === "/api/admin/sync-parlamentum" && req.method === "POST") {
    if (!credentials) {
      return send(503, { error: "Admin is not configured on this host." });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) {
      return send(401, { error: "Admin login required." });
    }
    const cooldown = enforceSyncCooldown(session.username);
    if (!cooldown.ok) {
      return send(
        429,
        {
          error: "Sync cooldown active. Try again shortly.",
          retryAfterSec: cooldown.retryAfterSec,
        },
        { "Retry-After": String(cooldown.retryAfterSec || 60) },
      );
    }
    const { refreshParlamentumLive } = await import("./parlamentumApi.mjs");
    const result = await refreshParlamentumLive(root);
    if (!result.ok) return send(503, result);
    return send(200, result);
  }

  if (path === "/api/admin/parlamentum-token" && req.method === "GET") {
    if (!credentials) {
      return send(503, { error: "Admin is not configured on this host." });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) {
      return send(401, { error: "Admin login required." });
    }
    const { parlamentumTokenProbe } = await import("./parlamentumToken.mjs");
    const status = await parlamentumTokenProbe(root);
    return send(200, {
      present: status.present,
      valid: status.valid,
      expiresAt: status.expiresAt,
      apiOk: status.apiOk,
    });
  }

  if (path === "/api/admin/parlamentum-token" && req.method === "POST") {
    if (!credentials) {
      return send(503, { error: "Admin is not configured on this host." });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) {
      return send(401, { error: "Admin login required." });
    }
    const body = await readJsonBody(req);
    try {
      const { writeParlamentumToken } = await import("./parlamentumToken.mjs");
      const status = await writeParlamentumToken(body.token, root);
      return send(200, {
        ok: true,
        present: true,
        valid: status.valid,
        expiresAt: status.expiresAt,
      });
    } catch (err) {
      return send(400, {
        error: err instanceof Error ? err.message : "Invalid token",
      });
    }
  }

  return send(404, { error: "Not found" });
}
