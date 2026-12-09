/**
 * Web Request/Response API for the Cursor/Next published host.
 * Local Node adapters (vite plugin / server.mjs) can wrap these too.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  clearLoginRateLimitAll,
  clearSessionCookieHeader,
  COOKIE,
  createSessionToken,
  enforceLoginRateLimit,
  enforceSyncCooldown,
  loadAdminCredentials,
  loginFailureDelay,
  loginRateLimitKey,
  matchAdminLogin,
  parseCookies,
  sessionCookieHeader,
  verifySessionToken,
} from "./adminSession.mjs";
import {
  handleMediaProxyWeb,
  maskRemoteMediaUrls,
  warmOpaqueMediaFromDataRoot,
} from "./mediaProxy.mjs";
import {
  findMemberAcrossRosters,
  loadNewsPayload,
  loadStatePayload,
  refreshParlamentumLive,
  resolveMembersFeed,
} from "./parlamentumApi.mjs";
import {
  parlamentumTokenProbe,
  writeParlamentumToken,
} from "./parlamentumToken.mjs";

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function json(status, data, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control":
      status === 200 && !extraHeaders["Set-Cookie"]
        ? "public, max-age=30, stale-while-revalidate=60"
        : "no-store",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (k === "Set-Cookie") {
      const values = Array.isArray(v) ? v : [v];
      for (const cookie of values) {
        if (cookie) headers.append("Set-Cookie", String(cookie));
      }
      continue;
    }
    headers.set(k, String(v));
  }
  // Strip upstream media destinations from browser-visible JSON.
  const body = status >= 200 && status < 300 ? maskRemoteMediaUrls(data) : data;
  return new Response(JSON.stringify(body), { status, headers });
}

function pathOf(request) {
  try {
    return new URL(request.url).pathname;
  } catch {
    return "";
  }
}

/** Block cross-site state-changing calls that carry cookies. */
function refuseCrossSiteWrite(request) {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const site = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  // Only same-origin or explicit browser "none" (user-driven) writes.
  if (site === "same-origin" || site === "none") return null;
  return json(403, { error: "Cross-site request blocked." });
}

export async function handleAdminWeb(request, root = process.cwd()) {
  const path = pathOf(request);
  if (!path.startsWith("/api/admin")) return null;

  const crossSite = refuseCrossSiteWrite(request);
  if (crossSite) return crossSite;

  const credentials = await loadAdminCredentials(root);
  const cookies = parseCookies(request.headers.get("cookie") || "");

  if (path === "/api/admin/session" && request.method === "GET") {
    if (!credentials) {
      return json(200, { authenticated: false, configured: false });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) return json(200, { authenticated: false, configured: true });
    return json(200, {
      authenticated: true,
      configured: true,
      username: session.username,
    });
  }

  if (path === "/api/admin/login" && request.method === "POST") {
    if (!credentials) {
      return json(503, { error: "Admin is not configured on this host." });
    }
    const rateKey = loginRateLimitKey(request);
    const rate = enforceLoginRateLimit(request);
    if (!rate.ok) {
      return json(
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
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    const matched = matchAdminLogin(credentials, username, password);
    if (!matched.ok) {
      await loginFailureDelay();
      return json(
        401,
        { error: "Wrong username or password." },
        { "Set-Cookie": rate.setCookie },
      );
    }
    const clearRl = clearLoginRateLimitAll(rateKey, request);
    const token = createSessionToken(matched.username, credentials.password);
    if (!token) {
      return json(503, {
        error: "Admin session secret is not configured on this host.",
      });
    }
    return json(
      200,
      { ok: true, username: matched.username },
      {
        "Set-Cookie": [sessionCookieHeader(token, request), clearRl],
      },
    );
  }

  if (path === "/api/admin/logout" && request.method === "POST") {
    return json(
      200,
      { ok: true },
      { "Set-Cookie": clearSessionCookieHeader(request) },
    );
  }

  if (path === "/api/admin/sync-parlamentum" && request.method === "POST") {
    if (!credentials) {
      return json(503, { error: "Admin is not configured on this host." });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) {
      return json(401, { error: "Admin login required." });
    }
    const cooldown = enforceSyncCooldown(session.username);
    if (!cooldown.ok) {
      return json(
        429,
        {
          error: "Sync cooldown active. Try again shortly.",
          retryAfterSec: cooldown.retryAfterSec,
        },
        { "Retry-After": String(cooldown.retryAfterSec || 60) },
      );
    }
    const result = await refreshParlamentumLive(root);
    if (!result.ok) return json(503, result);
    return json(200, result);
  }

  if (path === "/api/admin/parlamentum-token" && request.method === "GET") {
    if (!credentials) {
      return json(503, { error: "Admin is not configured on this host." });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) {
      return json(401, { error: "Admin login required." });
    }
    const status = await parlamentumTokenProbe(root);
    return json(200, {
      present: status.present,
      valid: status.valid,
      expiresAt: status.expiresAt,
      apiOk: status.apiOk,
    });
  }

  if (path === "/api/admin/parlamentum-token" && request.method === "POST") {
    if (!credentials) {
      return json(503, { error: "Admin is not configured on this host." });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) {
      return json(401, { error: "Admin login required." });
    }
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    try {
      const status = await writeParlamentumToken(body.token, root);
      return json(200, {
        ok: true,
        present: true,
        valid: status.valid,
        expiresAt: status.expiresAt,
      });
    } catch (err) {
      return json(400, {
        error: err instanceof Error ? err.message : "Invalid token",
      });
    }
  }

  return json(404, { error: "Not found" });
}

export async function handleParlamentumWeb(request, root = process.cwd()) {
  const path = pathOf(request);
  if (
    !path.startsWith("/api/national-news") &&
    !path.startsWith("/api/parlamentum/state") &&
    !path.startsWith("/api/parlamentum/members")
  ) {
    return null;
  }

  try {
    // Public GETs only serve cache/disk — never trigger live Parlamentum syncs.
    const liveOpts = { allowLive: false };
    const token = null;

    if (path.startsWith("/api/parlamentum/members")) {
      const url = new URL(request.url);
      const roster =
        url.searchParams.get("roster") === "parliament"
          ? "parliament"
          : "government";
      const match = path.match(/^\/api\/parlamentum\/members(?:\/([^/]+))?$/);
      const memberId = match?.[1] ? decodeURIComponent(match[1]) : null;
      if (memberId) {
        const found = await findMemberAcrossRosters(
          root,
          token,
          memberId,
          liveOpts,
        );
        if (!found) return json(404, { error: "Member not found" });
        return json(200, found);
      }
      const members = await resolveMembersFeed(root, token, roster, liveOpts);
      if (!members) {
        return json(503, {
          error: "Parlamentum members unavailable",
          hint: "Run npm run sync:parlamentum with a Parlamentum token",
        });
      }
      return json(200, members);
    }

    if (path.startsWith("/api/parlamentum/state")) {
      const payload = await loadStatePayload(root, token, liveOpts);
      if (!payload) {
        return json(503, {
          error: "Parlamentum state unavailable",
          hint: "Run npm run sync:state with a Parlamentum token",
        });
      }
      return json(200, payload);
    }

    const payload = await loadNewsPayload(root, token, liveOpts);
    if (!payload) {
      return json(503, {
        error: "National news unavailable",
        hint: "Run npm run sync:news with a Parlamentum token",
      });
    }

    const match = path.match(/^\/api\/national-news(?:\/([^/]+))?$/);
    const articleId = match?.[1] ? decodeURIComponent(match[1]) : null;
    if (!articleId) return json(200, payload);

    const article = payload.articles.find((a) => a.id === articleId);
    if (!article) return json(404, { error: "Article not found" });
    return json(200, {
      paperName: payload.paperName,
      label: payload.label,
      article,
    });
  } catch (err) {
    console.error("[parlamentum-web]", err);
    return json(500, { error: "Parlamentum proxy failed" });
  }
}

export async function handleWebApi(request, root = process.cwd()) {
  const appRoot = root || APP_ROOT;
  // Ensure avatar/cover opaque keys exist before parallel /api/media loads.
  await warmOpaqueMediaFromDataRoot(appRoot);
  return (
    (await handleAdminWeb(request, appRoot)) ||
    (await handleMediaProxyWeb(request)) ||
    (await handleParlamentumWeb(request, appRoot)) ||
    json(404, { error: "Not found" })
  );
}

export function projectRoot() {
  // Prefer the app folder next to this module — published hosts often use a
  // different process.cwd() than the traced newfoundland-empire tree.
  return APP_ROOT;
}
