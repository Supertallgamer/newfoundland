import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PAPER_ID = "cmv3so5aq1z4a9k12rnpv195m";
const PAPER_NAME = "The Newfoundland Evening Herald";
const STATE_ID = "cmvtaocwz9jbr9nz5x0msznat";
const BASE = "https://parlamentum.org";
const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(MODULE_DIR, "..");

export async function readToken(root) {
  if (process.env.PARLAMENTUM_TOKEN?.trim()) {
    return process.env.PARLAMENTUM_TOKEN.trim();
  }
  for (const path of [
    process.env.PARLAMENTUM_TOKEN_FILE,
    "/tmp/parl-token.txt",
    resolve(root || APP_ROOT, ".parlamentum-token"),
    resolve(APP_ROOT, ".parlamentum-token"),
  ].filter(Boolean)) {
    try {
      const token = (await readFile(path, "utf8")).trim();
      if (token) return token;
    } catch {
      /* continue */
    }
  }
  return null;
}

/** Read cached JSON from server/data (never from publicly served static paths). */
async function readJson(root, relative) {
  const file = relative
    .replace(/^public\/data\//, "")
    .replace(/^server\/data\//, "")
    .replace(/^data\//, "");
  const candidates = [
    resolve(root || APP_ROOT, "server/data", file),
    resolve(APP_ROOT, "server/data", file),
    resolve(MODULE_DIR, "data", file),
    resolve(process.cwd(), "server/data", file),
  ];
  for (const path of candidates) {
    try {
      const raw = await readFile(path, "utf8");
      return JSON.parse(raw);
    } catch {
      /* try next */
    }
  }
  return null;
}

const NEWS_TTL_MS = 90_000;
const STATE_TTL_MS = 90_000;
const POLITICS_TTL_MS = 90_000;
const DETAIL_CONCURRENCY = 8;
const LIVE_FETCH_MS = 8_000;

async function fetchLive(url, token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_FETCH_MS);
  try {
    return await fetch(url, {
      headers: authHeaders(token),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** @type {{ news: { at: number, payload: object|null, inflight: Promise<object>|null }, state: { at: number, payload: object|null, inflight: Promise<object>|null }, politics: { at: number, payload: object|null, inflight: Promise<object>|null } }} */
const memory = {
  news: { at: 0, payload: null, inflight: null },
  state: { at: 0, payload: null, inflight: null },
  politics: { at: 0, payload: null, inflight: null },
};

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  }
  const runners = Array.from(
    { length: Math.min(limit, Math.max(items.length, 1)) },
    () => run(),
  );
  await Promise.all(runners);
  return results;
}

function summarizeBody(body) {
  const lines = String(body || "")
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
        .replace(/\[([^\]]*)\]\(([^)]+)\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/_([^_]+)_/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/&nbsp;/gi, " ")
        .replace(/^>\s?/, "")
        .replace(/\*\*/g, "")
        .trim(),
    )
    .filter((line) => line && !/^text$/i.test(line) && line.length > 40);

  return lines
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

/** First markdown image URL in a Herald body (used when coverUrl is empty). */
function firstBodyImageUrl(body) {
  const match = String(body || "").match(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/);
  const raw = match?.[1]?.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) return null;
  return raw;
}

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "User-Agent": "newfoundland-empire/1.0",
  };
}

async function fetchNewsLive(token) {
  const listRes = await fetchLive(
    `${BASE}/api/press/newspapers/${PAPER_ID}/articles`,
    token,
  );
  if (!listRes.ok) throw new Error(`list ${listRes.status}`);
  const list = await listRes.json();
  const summaries = (Array.isArray(list) ? list : list.articles || []).slice(
    0,
    40,
  );

  const fetched = await mapPool(summaries, DETAIL_CONCURRENCY, async (item) => {
    const detailRes = await fetchLive(
      `${BASE}/api/press/articles/${item.id}`,
      token,
    );
    if (!detailRes.ok) return null;
    const full = await detailRes.json();
    const body = full.body || "";
    return {
      id: full.id,
      title: full.title,
      body,
      summary: summarizeBody(body),
      coverUrl: full.coverUrl || firstBodyImageUrl(body) || null,
      topics: full.topics || [],
      createdAt: full.createdAt,
      author: full.author?.name || null,
      views: full.views ?? 0,
      likes: full.likes ?? 0,
      newspaper: {
        id: PAPER_ID,
        name: full.newspaper?.name || PAPER_NAME,
      },
      sourceUrl: `${BASE}/press/article/${full.id}`,
    };
  });

  return {
    source: "parlamentum-press-live",
    paperId: PAPER_ID,
    paperName: PAPER_NAME,
    label: "National News",
    syncedAt: new Date().toISOString(),
    articles: fetched.filter(Boolean),
  };
}

function absoluteAssetUrl(url) {
  if (!url) return null;
  if (String(url).startsWith("http")) return String(url);
  return `${BASE}${url}`;
}

function normalizePlayer(player) {
  if (!player?.id) return null;
  // Only keep a real avatar URL — invented /api/uploads/avatar-:id paths 404
  // and spam the console when a citizen has no portrait.
  return {
    id: player.id,
    name: player.name || "Unknown",
    avatarUrl: absoluteAssetUrl(player.avatarUrl),
  };
}

const ROLE_LABELS = {
  PRESIDENT: "Prime Minister / President",
  INTERIOR: "Interior Minister",
  FOREIGN: "Foreign Minister",
  FINANCE: "Finance Minister",
  DEFENSE: "Defence Minister",
  GOVERNOR: "Provincial Governor",
};

function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

function memberDescription({
  kind,
  roleLabel: label,
  name,
  stateName,
  region,
  partyName,
}) {
  if (kind === "president") {
    return `${name} serves as ${label} of ${stateName}. They lead His Majesty's Government, answer in the chamber, and speak for the Dominion at home and abroad.`;
  }
  if (kind === "minister") {
    return `${name} holds the office of ${label} in the Royal Government of ${stateName}. Their portfolio covers the day-to-day duties of that ministry within Parliament and the Crown's administration.`;
  }
  if (kind === "governor") {
    return `${name} is Governor of ${region || "a province"} under the Crown. They oversee provincial affairs and report through the imperial institutions of ${stateName}.`;
  }
  if (kind === "member") {
    return `${name} sits in the Commons for ${stateName}${
      partyName ? ` with ${partyName}` : ""
    }. They hold a seat among the ${label}.`;
  }
  return `${name} sits among the officers of ${stateName}.`;
}

/** Citizen dossier page on Parlamentum (href:/profile/:id). */
function profileUrlFor(id) {
  if (!id) return null;
  return `${BASE}/profile/${encodeURIComponent(String(id))}`;
}

/** Build clickable parliament/government roster from live state. */
export function buildMembersFromState(state) {
  const stateName = state.name || "the Dominion";
  const members = [];
  const seen = new Set();

  const push = (entry) => {
    if (!entry?.id || seen.has(entry.id)) return;
    seen.add(entry.id);
    members.push(entry);
  };

  const president = normalizePlayer(state.president);
  if (president) {
    const label = roleLabel("PRESIDENT");
    push({
      id: president.id,
      name: president.name,
      role: "PRESIDENT",
      roleLabel: label,
      kind: "president",
      avatarUrl: president.avatarUrl,
      summary: `${label} of ${stateName}.`,
      description: memberDescription({
        kind: "president",
        roleLabel: label,
        name: president.name,
        stateName,
      }),
      party: null,
      region: state.capital?.name || null,
      profileUrl: profileUrlFor(president.id),
    });
  }

  for (const row of state.ministers || []) {
    const player = normalizePlayer(row.player);
    if (!player) continue;
    const label = roleLabel(row.role);
    push({
      id: player.id,
      name: player.name,
      role: row.role || "MINISTER",
      roleLabel: label,
      kind: "minister",
      avatarUrl: player.avatarUrl,
      summary: `${label} in the Royal Government.`,
      description: memberDescription({
        kind: "minister",
        roleLabel: label,
        name: player.name,
        stateName,
      }),
      party: null,
      region: null,
      profileUrl: profileUrlFor(player.id),
    });
  }

  for (const region of state.regions || []) {
    const gov = normalizePlayer(region.autonomy?.governor);
    if (!gov) continue;
    const label = `Governor of ${region.name}`;
    push({
      id: gov.id,
      name: gov.name,
      role: "GOVERNOR",
      roleLabel: label,
      kind: "governor",
      avatarUrl: gov.avatarUrl,
      summary: `Governs ${region.name} under the Crown.`,
      description: memberDescription({
        kind: "governor",
        roleLabel: label,
        name: gov.name,
        stateName,
        region: region.name,
      }),
      party: null,
      region: region.name,
      profileUrl: profileUrlFor(gov.id),
    });
  }

  return {
    source: state.source || "parlamentum-members",
    roster: "government",
    syncedAt: state.syncedAt || new Date().toISOString(),
    stateId: state.id || STATE_ID,
    stateName,
    congressSeats: state.congressSeats ?? 0,
    members,
  };
}

function chamberRoleLabel(role, partyAbbr) {
  const abbr = partyAbbr || "Independent";
  if (role === "LEADER") return `Party Leader · ${abbr}`;
  if (role === "SECRETARY") return `Member of Parliament · ${abbr}`;
  return `Member of Parliament · ${abbr}`;
}

/** Full Commons roster from politics overview parliament.occupants. */
export function buildParliamentFromOverview(overview) {
  const stateName = overview.stateName || "the Dominion";
  const members = [];
  const seen = new Set();

  for (const party of overview.parliament || []) {
    for (const occ of party.occupants || []) {
      if (!occ?.id || seen.has(occ.id)) continue;
      seen.add(occ.id);
      const label = chamberRoleLabel(occ.role, party.abbr);
      members.push({
        id: occ.id,
        name: occ.name || "Unknown",
        role: occ.role || "MEMBER",
        roleLabel: label,
        kind: "member",
        avatarUrl: absoluteAssetUrl(occ.avatarUrl),
        summary: `Sits for ${party.abbr || "—"} · ${party.name || "party"}.`,
        description: memberDescription({
          kind: "member",
          roleLabel: label,
          name: occ.name || "Unknown",
          stateName,
          partyName: party.name || party.abbr,
        }),
        party: party.abbr || null,
        region: null,
        profileUrl: profileUrlFor(occ.id),
      });
    }
  }

  // Party leaders first, then other MPs, alphabetical within each group.
  members.sort((a, b) => {
    const aLead = a.role === "LEADER" ? 0 : 1;
    const bLead = b.role === "LEADER" ? 0 : 1;
    if (aLead !== bLead) return aLead - bLead;
    return a.name.localeCompare(b.name);
  });

  return {
    source: overview.source || "parlamentum-parliament",
    roster: "parliament",
    syncedAt: overview.syncedAt || new Date().toISOString(),
    stateId: overview.stateId || STATE_ID,
    stateName,
    congressSeats: overview.congressSeats ?? members.length,
    vacantSeats: overview.vacantSeats ?? 0,
    members,
  };
}

async function fetchStateLive(token) {
  const res = await fetchLive(`${BASE}/api/states/${STATE_ID}`, token);
  if (!res.ok) throw new Error(`state ${res.status}`);
  const full = await res.json();
  return {
    source: "parlamentum-state-live",
    syncedAt: new Date().toISOString(),
    id: full.id,
    name: full.name,
    government: full.government,
    ideology: full.ideology ?? null,
    congressSeats: full.congressSeats ?? 0,
    partyCount: full.partyCount ?? 0,
    flagUrl: absoluteAssetUrl(full.flagUrl),
    president: normalizePlayer(full.president),
    ministers: (full.ministers || []).map((m) => ({
      role: m.role,
      player: normalizePlayer(m.player),
    })),
    regions: (full.regions || []).map((r) => ({
      id: r.id,
      name: r.name,
      residents: r.residents ?? 0,
      autonomy: r.autonomy
        ? {
            since: r.autonomy.since,
            governor: normalizePlayer(r.autonomy.governor),
          }
        : null,
    })),
    elections: full.elections || null,
    capital: full.capital || null,
    citizenCount: full.citizenCount ?? null,
  };
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  res.end(JSON.stringify(data));
}

function cacheFresh(entry, ttlMs) {
  return Boolean(entry.payload) && Date.now() - entry.at < ttlMs;
}

async function refreshNews(root, token) {
  if (memory.news.inflight) return memory.news.inflight;
  memory.news.inflight = (async () => {
    let payload = null;
    if (token) {
      try {
        payload = await fetchNewsLive(token);
      } catch (err) {
        console.warn("[national-news] live fetch failed, using cache", err);
      }
    }
    if (!payload) {
      payload = await readJson(root, "server/data/national-news.json");
    }
    if (payload) {
      memory.news.payload = payload;
      memory.news.at = Date.now();
    }
    return payload;
  })().finally(() => {
    memory.news.inflight = null;
  });
  return memory.news.inflight;
}

/**
 * Load national news. Live Parlamentum fetches only run when allowLive is true
 * (admin refresh). Public GETs must pass allowLive: false so visitors cannot
 * trigger expensive upstream syncs.
 */
export async function loadNewsPayload(root, token, { allowLive = false } = {}) {
  const liveToken = allowLive ? token : null;

  if (cacheFresh(memory.news, NEWS_TTL_MS)) {
    return memory.news.payload;
  }

  // Stale-while-revalidate: return last good payload immediately.
  if (memory.news.payload) {
    if (liveToken) void refreshNews(root, liveToken);
    return memory.news.payload;
  }

  const disk = await readJson(root, "server/data/national-news.json");
  if (disk) {
    memory.news.payload = disk;
    memory.news.at = Date.now();
    if (liveToken) {
      memory.news.at = 0;
      void refreshNews(root, liveToken);
    }
    return disk;
  }

  // Public requests never wait on a live/hanging upstream fetch.
  if (!liveToken) return null;
  return refreshNews(root, liveToken);
}

async function refreshState(root, token) {
  if (memory.state.inflight) return memory.state.inflight;
  memory.state.inflight = (async () => {
    let payload = null;
    if (token) {
      try {
        payload = await fetchStateLive(token);
      } catch (err) {
        console.warn("[parlamentum-state] live failed", err);
      }
    }
    if (!payload) {
      payload = await readJson(root, "server/data/parlamentum-state.json");
    }
    if (payload) {
      memory.state.payload = payload;
      memory.state.at = Date.now();
    }
    return payload;
  })().finally(() => {
    memory.state.inflight = null;
  });
  return memory.state.inflight;
}

export async function loadStatePayload(root, token, { allowLive = false } = {}) {
  const liveToken = allowLive ? token : null;

  if (cacheFresh(memory.state, STATE_TTL_MS)) {
    return memory.state.payload;
  }

  if (memory.state.payload) {
    if (liveToken) void refreshState(root, liveToken);
    return memory.state.payload;
  }

  const disk = await readJson(root, "server/data/parlamentum-state.json");
  if (disk) {
    memory.state.payload = disk;
    memory.state.at = Date.now();
    if (liveToken) {
      memory.state.at = 0;
      void refreshState(root, liveToken);
    }
    return disk;
  }

  if (!liveToken) return null;
  return refreshState(root, liveToken);
}

async function fetchPoliticsLive(token) {
  const res = await fetchLive(
    `${BASE}/api/politics/overview?stateId=${STATE_ID}`,
    token,
  );
  if (!res.ok) throw new Error(`politics ${res.status}`);
  const full = await res.json();
  return {
    source: "parlamentum-politics-live",
    syncedAt: new Date().toISOString(),
    stateId: STATE_ID,
    stateName: full.stateName || "Dominion of Newfoundland",
    congressSeats: full.congressSeats ?? 0,
    vacantSeats: full.vacantSeats ?? 0,
    parliament: full.parliament || [],
  };
}

async function refreshPolitics(root, token) {
  if (memory.politics.inflight) return memory.politics.inflight;
  memory.politics.inflight = (async () => {
    let payload = null;
    if (token) {
      try {
        payload = await fetchPoliticsLive(token);
      } catch (err) {
        console.warn("[parlamentum-politics] live failed", err);
      }
    }
    if (!payload) {
      payload = await readJson(root, "server/data/parlamentum-politics.json");
    }
    if (payload) {
      memory.politics.payload = payload;
      memory.politics.at = Date.now();
    }
    return payload;
  })().finally(() => {
    memory.politics.inflight = null;
  });
  return memory.politics.inflight;
}

export async function loadPoliticsPayload(
  root,
  token,
  { allowLive = false } = {},
) {
  const liveToken = allowLive ? token : null;

  if (cacheFresh(memory.politics, POLITICS_TTL_MS)) {
    return memory.politics.payload;
  }

  if (memory.politics.payload) {
    if (liveToken) void refreshPolitics(root, liveToken);
    return memory.politics.payload;
  }

  const disk = await readJson(root, "server/data/parlamentum-politics.json");
  if (disk) {
    memory.politics.payload = disk;
    memory.politics.at = Date.now();
    if (liveToken) {
      memory.politics.at = 0;
      void refreshPolitics(root, liveToken);
    }
    return disk;
  }

  if (!liveToken) return null;
  return refreshPolitics(root, liveToken);
}

/** Fill missing government portraits from the Commons roster (same citizen ids). */
async function withBackfilledAvatars(root, token, feed, { allowLive = false } = {}) {
  if (!feed?.members?.length) return feed;
  const missing = feed.members.filter((m) => m && !m.avatarUrl);
  if (!missing.length) return feed;

  const politics =
    (await loadPoliticsPayload(root, token, { allowLive })) ||
    (await readJson(root, "server/data/parlamentum-politics-members.json"));
  const byId = new Map();
  const rows = Array.isArray(politics?.members)
    ? politics.members
    : buildParliamentFromOverview(politics || {})?.members || [];
  for (const row of rows) {
    if (row?.id && row.avatarUrl) byId.set(row.id, row.avatarUrl);
  }
  if (!byId.size) return feed;

  return {
    ...feed,
    members: feed.members.map((m) =>
      m?.avatarUrl || !byId.has(m.id)
        ? m
        : { ...m, avatarUrl: byId.get(m.id) },
    ),
  };
}

export async function resolveMembersFeed(
  root,
  token,
  roster = "government",
  { allowLive = false } = {},
) {
  if (roster === "parliament") {
    const politics = await loadPoliticsPayload(root, token, { allowLive });
    if (politics) return buildParliamentFromOverview(politics);
    // Prebuilt roster file — used when overview cache is missing on the host.
    return readJson(root, "server/data/parlamentum-politics-members.json");
  }
  const state = await loadStatePayload(root, token, { allowLive });
  const feed = state
    ? buildMembersFromState(state)
    : await readJson(root, "server/data/parlamentum-members.json");
  return withBackfilledAvatars(root, token, feed, { allowLive });
}

export async function findMemberAcrossRosters(
  root,
  token,
  memberId,
  { allowLive = false } = {},
) {
  const [government, parliament] = await Promise.all([
    resolveMembersFeed(root, token, "government", { allowLive }),
    resolveMembersFeed(root, token, "parliament", { allowLive }),
  ]);
  const fromParliament = parliament?.members.find((m) => m.id === memberId);
  if (fromParliament) {
    return { member: fromParliament, feed: parliament };
  }
  const fromGovernment = government?.members.find((m) => m.id === memberId);
  if (fromGovernment) {
    return { member: fromGovernment, feed: government };
  }
  return null;
}

/** Admin-only: refresh news/state/politics from Parlamentum with the server token. */
export async function refreshParlamentumLive(root) {
  const token = await readToken(root);
  if (!token) {
    return { ok: false, error: "Parlamentum token is not configured." };
  }
  const [news, state, politics] = await Promise.all([
    refreshNews(root, token),
    refreshState(root, token),
    refreshPolitics(root, token),
  ]);
  return {
    ok: true,
    news: Boolean(news),
    state: Boolean(state),
    politics: Boolean(politics),
    syncedAt: new Date().toISOString(),
  };
}

export function createParlamentumApi(root) {
  return async function handleParlamentum(req, res) {
    const url = req.url || "";
    if (
      !url.startsWith("/api/national-news") &&
      !url.startsWith("/api/parlamentum/state") &&
      !url.startsWith("/api/parlamentum/members")
    ) {
      return false;
    }

    try {
      // Public reads never trigger live Parlamentum syncs (token unused here).
      const token = null;
      const liveOpts = { allowLive: false };

      if (
        url.startsWith("/api/parlamentum/state") ||
        url.startsWith("/api/parlamentum/members")
      ) {
        if (url.startsWith("/api/parlamentum/members")) {
          const pathOnly = url.split("?")[0];
          const query = new URL(url, "http://local").searchParams;
          const roster =
            query.get("roster") === "parliament" ? "parliament" : "government";
          const match = pathOnly.match(
            /^\/api\/parlamentum\/members(?:\/([^/?#]+))?/,
          );
          const memberId = match?.[1] ? decodeURIComponent(match[1]) : null;
          if (memberId) {
            const found = await findMemberAcrossRosters(
              root,
              token,
              memberId,
              liveOpts,
            );
            if (!found) {
              sendJson(res, 404, { error: "Member not found" });
              return true;
            }
            sendJson(res, 200, found);
            return true;
          }
          const members = await resolveMembersFeed(
            root,
            token,
            roster,
            liveOpts,
          );
          if (!members) {
            sendJson(res, 503, {
              error: "Parlamentum members unavailable",
              hint: "Run npm run sync:parlamentum with a Parlamentum token",
            });
            return true;
          }
          sendJson(res, 200, members);
          return true;
        }

        const payload = await loadStatePayload(root, token, liveOpts);
        if (!payload) {
          sendJson(res, 503, {
            error: "Parlamentum state unavailable",
            hint: "Run npm run sync:state with a Parlamentum token",
          });
          return true;
        }
        sendJson(res, 200, payload);
        return true;
      }

      const payload = await loadNewsPayload(root, token, liveOpts);
      if (!payload) {
        sendJson(res, 503, {
          error: "National news unavailable",
          hint: "Run npm run sync:news with a Parlamentum token",
        });
        return true;
      }

      const match = url.match(/^\/api\/national-news(?:\/([^/?#]+))?/);
      const articleId = match?.[1] ? decodeURIComponent(match[1]) : null;
      if (!articleId) {
        sendJson(res, 200, payload);
        return true;
      }

      const article = payload.articles.find((a) => a.id === articleId);
      if (!article) {
        sendJson(res, 404, { error: "Article not found" });
        return true;
      }
      sendJson(res, 200, {
        paperName: payload.paperName,
        label: payload.label,
        article,
      });
      return true;
    } catch (err) {
      console.error("[parlamentum-proxy]", err);
      sendJson(res, 500, { error: "Parlamentum proxy failed" });
      return true;
    }
  };
}
