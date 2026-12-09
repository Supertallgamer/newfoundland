#!/usr/bin/env node
/**
 * Parlamentum token refresh agent
 *
 * When the site's Parlamentum JWT is missing/expired:
 * 1) Read localStorage.token from a signed-in Chrome via CDP (default :9399)
 * 2) Admin-login to the Newfoundland site
 * 3) POST the token to /api/admin/parlamentum-token
 * 4) Optionally update Vercel env PARLAMENTUM_TOKEN (if VERCEL_TOKEN is set)
 *
 * Does NOT store or use your Parlamentum password — Chrome must already be
 * signed into parlamentum.org (same CDP setup as the gameplay agent).
 *
 * Env (required for push): SITE_URL, ADMIN_USERNAME, ADMIN_DOOR_CODE
 * Optional: CDP_URL (default http://127.0.0.1:9399), FORCE=1,
 *           VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID
 */

import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadDotEnv() {
  try {
    const raw = readFileSync(resolve(ROOT, ".env.local"), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!m) continue;
      if (!process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {
    /* optional */
  }
}

loadDotEnv();

const SITE_URL = (process.env.SITE_URL || "http://127.0.0.1:3947").replace(
  /\/$/,
  "",
);
const CDP_URL = (process.env.CDP_URL || "http://127.0.0.1:9399").replace(
  /\/$/,
  "",
);
const ADMIN_USERNAME = process.env.ADMIN_USERNAME?.trim() || "";
const ADMIN_DOOR_CODE =
  process.env.ADMIN_DOOR_CODE?.trim() ||
  process.env.ADMIN_PASSWORD?.trim() ||
  "";
const FORCE = process.env.FORCE === "1" || process.env.FORCE === "true";
const SKIP_SYNC = process.env.SKIP_SYNC === "1" || process.env.SKIP_SYNC === "true";

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

function decodeExp(token) {
  try {
    const json = Buffer.from(token.split(".")[1], "base64url").toString("utf8");
    return Number(JSON.parse(json).exp) || null;
  } catch {
    return null;
  }
}

async function siteTokenStatus(cookieHeader) {
  const res = await fetch(`${SITE_URL}/api/admin/parlamentum-token`, {
    headers: cookieHeader ? { Cookie: cookieHeader } : {},
  });
  if (!res.ok) {
    return { ok: false, status: res.status, body: await res.text() };
  }
  return { ok: true, ...(await res.json()) };
}

async function adminLogin() {
  if (!ADMIN_USERNAME || !ADMIN_DOOR_CODE) {
    throw new Error(
      "Set ADMIN_USERNAME and ADMIN_DOOR_CODE (or ADMIN_PASSWORD) for the agent.",
    );
  }
  const res = await fetch(`${SITE_URL}/api/admin/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "same-origin",
    },
    body: JSON.stringify({
      username: ADMIN_USERNAME,
      password: ADMIN_DOOR_CODE,
    }),
  });
  const setCookie = res.headers.getSetCookie?.() || [];
  const legacy = res.headers.get("set-cookie");
  const cookies = setCookie.length
    ? setCookie
    : legacy
      ? [legacy]
      : [];
  const cookieHeader = cookies
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ");
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Admin login failed (${res.status}): ${body.error || ""}`);
  }
  if (!cookieHeader) {
    throw new Error("Admin login ok but no session cookie returned.");
  }
  return cookieHeader;
}

async function pushToken(cookieHeader, token) {
  const res = await fetch(`${SITE_URL}/api/admin/parlamentum-token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieHeader,
      "Sec-Fetch-Site": "same-origin",
    },
    body: JSON.stringify({ token }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Push failed (${res.status}): ${body.error || ""}`);
  }
  return body;
}

/** One-shot live refresh — seconds of host CPU, not a polling loop. */
async function syncParlamentum(cookieHeader) {
  const res = await fetch(`${SITE_URL}/api/admin/sync-parlamentum`, {
    method: "POST",
    headers: {
      Cookie: cookieHeader,
      "Sec-Fetch-Site": "same-origin",
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `Sync failed (${res.status}): ${body.error || JSON.stringify(body)}`,
    );
  }
  return body;
}

/** Read localStorage.token from any parlamentum.org tab via Chrome CDP. */
async function readTokenFromChrome() {
  const tabsRes = await fetch(`${CDP_URL}/json`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!tabsRes.ok) {
    throw new Error(`CDP ${CDP_URL}/json → ${tabsRes.status}`);
  }
  const tabs = await tabsRes.json();
  const page =
    tabs.find(
      (t) =>
        t.type === "page" &&
        typeof t.url === "string" &&
        t.url.includes("parlamentum.org") &&
        t.webSocketDebuggerUrl,
    ) ||
    tabs.find((t) => t.type === "page" && t.webSocketDebuggerUrl);

  if (!page?.webSocketDebuggerUrl) {
    throw new Error(
      "No Chrome page via CDP. Open parlamentum.org signed-in with remote debugging on 9399.",
    );
  }

  const WS = await importWebsocket();

  const token = await new Promise((resolvePromise, reject) => {
    const ws = new WS(page.webSocketDebuggerUrl);
    let id = 0;
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error("CDP timeout reading localStorage.token"));
    }, 15000);

    function call(method, params = {}) {
      id += 1;
      const msgId = id;
      return new Promise((res, rej) => {
        const onMessage = (data) => {
          let msg;
          try {
            msg = JSON.parse(String(data));
          } catch {
            return;
          }
          if (msg.id !== msgId) return;
          ws.off?.("message", onMessage);
          if (msg.error) rej(new Error(JSON.stringify(msg.error)));
          else res(msg.result);
        };
        ws.on("message", onMessage);
        ws.send(JSON.stringify({ id: msgId, method, params }));
      });
    }

    ws.on("open", async () => {
      try {
        await call("Runtime.enable");
        // Navigate if needed
        if (!String(page.url || "").includes("parlamentum.org")) {
          await call("Page.enable");
          await call("Page.navigate", { url: "https://parlamentum.org/" });
          await new Promise((r) => setTimeout(r, 4000));
        }
        const result = await call("Runtime.evaluate", {
          expression: "localStorage.getItem('token')",
          returnByValue: true,
        });
        const value = result?.result?.value;
        clearTimeout(timer);
        ws.close();
        if (!value || typeof value !== "string") {
          reject(
            new Error(
              "localStorage.token empty — log into parlamentum.org in that Chrome profile.",
            ),
          );
          return;
        }
        resolvePromise(value);
      } catch (err) {
        clearTimeout(timer);
        try {
          ws.close();
        } catch {
          /* ignore */
        }
        reject(err);
      }
    });
    ws.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  return token;
}

async function importWebsocket() {
  // Node 22+ has global WebSocket; fall back to undici if needed.
  if (typeof WebSocket !== "undefined") return WebSocket;
  try {
    const { WebSocket: WS } = await import("undici");
    return WS;
  } catch {
    throw new Error("Need Node 22+ WebSocket or undici for CDP.");
  }
}

async function updateVercelEnv(token) {
  const vercelToken = process.env.VERCEL_TOKEN?.trim();
  const projectId = process.env.VERCEL_PROJECT_ID?.trim();
  if (!vercelToken || !projectId) {
    log("Vercel env update skipped (set VERCEL_TOKEN + VERCEL_PROJECT_ID).");
    return false;
  }
  const team = process.env.VERCEL_TEAM_ID?.trim();
  const q = team ? `?teamId=${encodeURIComponent(team)}` : "";
  const listRes = await fetch(
    `https://api.vercel.com/v9/projects/${projectId}/env${q}`,
    { headers: { Authorization: `Bearer ${vercelToken}` } },
  );
  const list = await listRes.json();
  const existing = (list.envs || []).find((e) => e.key === "PARLAMENTUM_TOKEN");
  if (existing?.id) {
    const res = await fetch(
      `https://api.vercel.com/v9/projects/${projectId}/env/${existing.id}${q}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${vercelToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ value: token }),
      },
    );
    if (!res.ok) {
      throw new Error(`Vercel PATCH env failed: ${res.status} ${await res.text()}`);
    }
    log("Updated Vercel PARLAMENTUM_TOKEN (redeploy to apply on all instances).");
  } else {
    const res = await fetch(
      `https://api.vercel.com/v10/projects/${projectId}/env${q}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${vercelToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          key: "PARLAMENTUM_TOKEN",
          value: token,
          type: "encrypted",
          target: ["production", "preview", "development"],
        }),
      },
    );
    if (!res.ok) {
      throw new Error(`Vercel POST env failed: ${res.status} ${await res.text()}`);
    }
    log("Created Vercel PARLAMENTUM_TOKEN.");
  }
  return true;
}

async function main() {
  log(`site=${SITE_URL} cdp=${CDP_URL} force=${FORCE} skipSync=${SKIP_SYNC}`);

  const cookie = await adminLogin();
  log("Admin session ok");

  const status = await siteTokenStatus(cookie);
  let needToken = true;
  if (!status.ok) {
    log("Could not read site token status:", status.status, status.body);
  } else {
    log(
      `Site token present=${status.present} valid=${status.valid} exp=${status.expiresAt} apiOk=${status.apiOk}`,
    );
    if (status.valid && status.apiOk !== false && !FORCE) {
      log("Token still good — skipping Chrome/token push.");
      needToken = false;
    }
  }

  if (needToken) {
    log("Reading token from Chrome CDP…");
    const token = await readTokenFromChrome();
    const exp = decodeExp(token);
    log(
      `Got browser token exp=${exp ? new Date(exp * 1000).toISOString() : "unknown"}`,
    );

    await writeFileSafe(resolve(ROOT, ".parlamentum-token"), token);
    await writeFileSafe("/tmp/parl-token.txt", token);

    const pushed = await pushToken(cookie, token);
    log("Pushed to site:", JSON.stringify(pushed));

    try {
      await updateVercelEnv(token);
    } catch (err) {
      log("Vercel update failed:", err instanceof Error ? err.message : err);
    }
  }

  if (SKIP_SYNC) {
    log("SKIP_SYNC set — not calling sync-parlamentum.");
  } else {
    log("Refreshing live Parlamentum feeds on the site…");
    const synced = await syncParlamentum(cookie);
    log("Sync ok:", JSON.stringify(synced));
  }

  log("Done.");
}

async function writeFileSafe(path, token) {
  try {
    await writeFile(path, `${token}\n`, "utf8");
  } catch (err) {
    log("write skip", path, err instanceof Error ? err.message : err);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
