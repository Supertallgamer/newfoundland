/**
 * Web Request/Response API for the Next published host.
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
import { clearCitizenCookieHeader } from "./citizenStore.mjs";
import { openStaffCitizenSession } from "./staffCitizen.mjs";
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
import { handleCitizenWeb } from "./citizenApi.mjs";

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
    let staffCookie = null;
    try {
      const staff = await openStaffCitizenSession(matched.username, request);
      staffCookie = staff.cookie;
    } catch (err) {
      console.error("[admin] citizen bridge failed", err);
    }
    return json(
      200,
      { ok: true, username: matched.username },
      {
        "Set-Cookie": [
          sessionCookieHeader(token, request),
          clearRl,
          ...(staffCookie ? [staffCookie] : []),
        ].filter(Boolean),
      },
    );
  }

  if (path === "/api/admin/logout" && request.method === "POST") {
    return json(
      200,
      { ok: true },
      {
        "Set-Cookie": [
          clearSessionCookieHeader(request),
          clearCitizenCookieHeader(request),
        ],
      },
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

  if (path === "/api/admin/citizens" && request.method === "GET") {
    if (!credentials) {
      return json(503, { error: "Admin is not configured on this host." });
    }
    const session = verifySessionToken(cookies[COOKIE], credentials.password);
    if (!session) {
      return json(401, { error: "Admin login required." });
    }
    try {
      const { listCitizenApplications } = await import("./citizenStore.mjs");
      const url = new URL(request.url);
      const status = url.searchParams.get("status") || "pending";
      const citizens = await listCitizenApplications(status);
      return json(200, { citizens });
    } catch (err) {
      return json(400, {
        error: err instanceof Error ? err.message : "Could not list applications",
      });
    }
  }

  const citizenStatusMatch = path.match(
    /^\/api\/admin\/citizens\/([^/]+)\/status$/,
  );
  if (citizenStatusMatch && request.method === "POST") {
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
      const { setCitizenStatus } = await import("./citizenStore.mjs");
      const citizen = await setCitizenStatus(
        decodeURIComponent(citizenStatusMatch[1]),
        body.status,
      );
      return json(200, { ok: true, citizen });
    } catch (err) {
      return json(400, {
        error: err instanceof Error ? err.message : "Could not update status",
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
    // Public GETs serve cache only. Live Parlamentum pulls run from admin sync
    // (/api/admin/refresh) so visitors cannot exhaust upstream quota.
    const { readToken } = await import("./parlamentumApi.mjs");
    const token = await readToken(root);
    const liveOpts = { allowLive: false };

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

/**
 * Public metric stubs — some browsers/extensions probe these empire paths and
 * otherwise leave red 404s in the visitor console ("Preserve log").
 */
async function handlePublicMetricsWeb(request, root = APP_ROOT) {
  const path = pathOf(request);
  const routes = new Set([
    "/api/national-debt",
    "/api/citizenship/stats",
    "/api/active-population",
  ]);
  if (!routes.has(path)) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json(405, { error: "Method not allowed" });
  }

  let citizenCount = 0;
  let activePopulation = 0;
  let registeredOnSite = 0;
  try {
    const { readToken } = await import("./parlamentumApi.mjs");
    const token = await readToken(root);
    const state = await loadStatePayload(root, token, { allowLive: false });
    if (state) {
      citizenCount = Number(state.citizenCount) || 0;
      const regions = Array.isArray(state.regions) ? state.regions : [];
      activePopulation = regions.reduce(
        (sum, region) => sum + (Number(region?.residents) || 0),
        0,
      );
      if (!activePopulation) activePopulation = citizenCount;
    }
  } catch {
    /* keep zeros */
  }
  try {
    const { sql } = await import("./db.mjs");
    const rows = await sql(`select count(*)::int as n from citizens`);
    registeredOnSite = Number(rows?.[0]?.n) || 0;
  } catch {
    /* table may not exist yet */
  }

  const asOf = new Date().toISOString();
  if (path === "/api/national-debt") {
    return json(200, {
      source: "newfoundland-empire",
      label: "National Debt",
      currency: "NFL£",
      debt: 0,
      asOf,
      note: "The Imperial Treasury has not published a consolidated debt figure on this site.",
    });
  }
  if (path === "/api/citizenship/stats") {
    return json(200, {
      source: "newfoundland-empire",
      label: "Citizenship",
      citizens: citizenCount,
      registeredOnSite,
      asOf,
    });
  }
  return json(200, {
    source: "newfoundland-empire",
    label: "Active Population",
    population: activePopulation,
    citizens: citizenCount,
    asOf,
  });
}

/**
 * Legacy / alternate vote list paths some clients probe. Serve the real open
 * votes payload so the console does not show 404 for these aliases.
 */
async function handleLegacyVoteAliasesWeb(request) {
  const path = pathOf(request);
  const aliases = new Set([
    "/api/v1/votes",
    "/api/v1/votes/active",
    "/api/voting/questions",
    "/api/questions",
  ]);
  if (!aliases.has(path)) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json(405, { error: "Method not allowed" });
  }
  try {
    const { listVotes, purgeSeedVotes } = await import("./citizenStore.mjs");
    await purgeSeedVotes();
    const votes = await listVotes();
    return json(200, { votes, questions: votes });
  } catch (err) {
    console.error("[legacy-votes]", err);
    return json(200, { votes: [], questions: [] });
  }
}

export async function handleWebApi(request, root = process.cwd()) {
  const appRoot = root || APP_ROOT;
  // Ensure avatar/cover opaque keys exist before parallel /api/media loads.
  await warmOpaqueMediaFromDataRoot(appRoot);
  return (
    (await handleAdminWeb(request, appRoot)) ||
    (await handleCitizenWeb(request)) ||
    (await handleMediaProxyWeb(request)) ||
    (await handleParlamentumWeb(request, appRoot)) ||
    (await handlePublicMetricsWeb(request, appRoot)) ||
    (await handleLegacyVoteAliasesWeb(request)) ||
    json(404, { error: "Not found" })
  );
}

export function projectRoot() {
  // Prefer the app folder next to this module — published hosts often use a
  // different process.cwd() than the traced newfoundland-empire tree.
  return APP_ROOT;
}
