/**
 * Same-origin image proxy with local cache.
 * Browser hits /api/media; server fetches allowlisted remotes once, then serves
 * from memory + disk so repeat views stay fast and avoid CORB / upstream 503s.
 * Redirects are followed only while every hop stays on the allowlist (no SSRF).
 * SVG is refused (scriptable), and the disk cache is capped.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MEDIA_URL_KEYS } from "./mediaUrlKeys.gen.mjs";

const ALLOWED_HOSTS = new Set([
  "i.ibb.co",
  "ibb.co",
  "imgbb.com",
  "www.imgbb.com",
  "parlamentum.org",
  "www.parlamentum.org",
  "i.hizliresim.com",
]);

/** Raster only — never serve image/svg+xml (scriptable XSS vector). */
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

const MAX_BYTES = 4 * 1024 * 1024;
const FETCH_MS = 8_000;
const MAX_REDIRECTS = 3;
const MEMORY_MAX_ENTRIES = 80;
const DISK_MAX_ENTRIES = 200;
const DISK_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const BROWSER_MAX_AGE = 60 * 60 * 24; // 1 day

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const CACHE_DIRS = [
  join("/tmp", "nfld-media-cache"),
  join(MODULE_DIR, ".media-cache"),
];

/** @type {Map<string, { buf: Buffer, type: string, at: number }>} */
const memory = new Map();
/** @type {Map<string, Promise<{ buf: Buffer, type: string }|null>>} */
const inflight = new Map();
/** @type {Map<string, string>} opaque key → remote https URL (never sent to browsers). */
const urlByKey = new Map();

// Seed from the generated module so every cold instance resolves keys without /tmp.
for (const [key, url] of Object.entries(MEDIA_URL_KEYS || {})) {
  if (/^[a-f0-9]{64}$/i.test(key) && typeof url === "string") {
    urlByKey.set(key, url);
  }
}

let resolvedCacheDir = "";
/** Serialize disk prune/write so concurrent fetches don't race the cap. */
let diskWriteChain = Promise.resolve();
let keysHydrated = false;

function hostAllowed(hostname) {
  // Exact allowlist only — no suffix matching (blocks lookalikes like xibb.co).
  const host = String(hostname || "").toLowerCase();
  return Boolean(host) && ALLOWED_HOSTS.has(host);
}

function isPrivateOrLocalHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^100\.(6[4-9]|[7-9]\d|1[0-2]\d)\./.test(host)
  );
}

export function parseProxyTarget(raw, base) {
  if (!raw || typeof raw !== "string") return null;
  let url;
  try {
    url = base ? new URL(raw, base) : new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!hostAllowed(url.hostname)) return null;
  if (isPrivateOrLocalHost(url.hostname)) return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  return url.href;
}

function cacheKey(target) {
  return createHash("sha256").update(target).digest("hex");
}

export function opaqueMediaKey(url) {
  const target = parseProxyTarget(url);
  if (!target) return null;
  return cacheKey(target);
}

/** Same-origin media URL that does not expose the upstream fetch target. */
export function registerOpaqueMediaUrl(url) {
  const target = parseProxyTarget(url);
  if (!target) return null;
  const key = cacheKey(target);
  urlByKey.set(key, target);
  void persistUrlKeys();
  return `/api/media/k/${key}`;
}

export function resolveOpaqueMediaKey(key) {
  if (!key || !/^[a-f0-9]{64}$/i.test(key)) return null;
  return urlByKey.get(key) || null;
}

async function keysFilePath() {
  const dir = await ensureCacheDir();
  if (!dir) return "";
  return join(dir, "url-keys.json");
}

async function persistUrlKeys() {
  const path = await keysFilePath();
  if (!path) return;
  try {
    const obj = Object.fromEntries(urlByKey.entries());
    await writeFile(path, JSON.stringify(obj));
  } catch {
    /* best-effort */
  }
}

function ingestUrlKeyMap(raw) {
  if (!raw || typeof raw !== "object") return 0;
  let added = 0;
  for (const [key, url] of Object.entries(raw)) {
    if (!/^[a-f0-9]{64}$/i.test(key) || typeof url !== "string") continue;
    if (urlByKey.has(key)) continue;
    const target = parseProxyTarget(url);
    if (!target) continue;
    urlByKey.set(key, target);
    added += 1;
  }
  return added;
}

async function hydrateUrlKeys() {
  if (keysHydrated) return;
  keysHydrated = true;
  const path = await keysFilePath();
  if (!path) return;
  try {
    ingestUrlKeyMap(JSON.parse(await readFile(path, "utf8")));
  } catch {
    /* empty registry is fine */
  }
}

/** Shipped key→url map so every cold instance can resolve /api/media/k/… */
async function loadShippedUrlKeys(root) {
  // Module seed already loaded; also merge server/data JSON when present.
  let added = ingestUrlKeyMap(MEDIA_URL_KEYS);
  try {
    added += ingestUrlKeyMap(
      JSON.parse(await readFile(join(root, "server/data/media-url-keys.json"), "utf8")),
    );
  } catch {
    /* optional */
  }
  return added;
}

/**
 * Register opaque keys from shipped JSON feeds so /api/media/k/… works even
 * before a masked API response runs (cold publish / parallel image loads).
 */
let mediaWarmed = false;

export async function warmOpaqueMediaFromDataRoot(root, { force = false } = {}) {
  if (mediaWarmed && !force) return;
  mediaWarmed = true;
  await hydrateUrlKeys();
  await loadShippedUrlKeys(root);
  const files = [
    "server/data/parlamentum-members.json",
    "server/data/parlamentum-politics-members.json",
    "server/data/parlamentum-politics.json",
    "server/data/parlamentum-state.json",
    "server/data/national-news.json",
    "server/data/media-url-keys.json",
  ];
  let changed = false;
  for (const rel of files) {
    try {
      const raw = JSON.parse(await readFile(join(root, rel), "utf8"));
      const before = urlByKey.size;
      // media-url-keys.json is already a key→url map
      if (rel.endsWith("media-url-keys.json")) {
        if (ingestUrlKeyMap(raw)) changed = true;
      } else {
        maskRemoteMediaUrls(raw);
        if (urlByKey.size !== before) changed = true;
      }
    } catch {
      /* missing feed is fine */
    }
  }
  if (changed) void persistUrlKeys();
}

/** True only for raster assets — never citizen profiles or country pages. */
export function isProxyableImageUrl(raw) {
  const target = parseProxyTarget(raw);
  if (!target) return false;
  try {
    const url = new URL(target);
    const host = url.hostname.toLowerCase();
    const path = url.pathname;
    // Image hosts are always media.
    if (
      host === "i.ibb.co" ||
      host === "ibb.co" ||
      host === "imgbb.com" ||
      host === "www.imgbb.com" ||
      host === "i.hizliresim.com"
    ) {
      return true;
    }
    // Parlamentum uploads / explicit image files only — not /profile/:id etc.
    if (host === "parlamentum.org" || host === "www.parlamentum.org") {
      if (/\/api\/uploads\//i.test(path)) return true;
      if (/\.(png|jpe?g|gif|webp)$/i.test(path)) return true;
      return false;
    }
    return /\.(png|jpe?g|gif|webp)$/i.test(path);
  } catch {
    return false;
  }
}

/** Replace allowlisted remote image URLs in JSON with opaque /api/media/k/… paths. */
export function maskRemoteMediaUrls(value) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^https:\/\//i.test(trimmed) && isProxyableImageUrl(trimmed)) {
      return registerOpaqueMediaUrl(trimmed) || trimmed;
    }
    // Herald bodies / markdown may embed several image URLs.
    if (trimmed.includes("https://") && /!\[[^\]]*\]\(https:\/\//i.test(trimmed)) {
      return trimmed.replace(
        /(!\[[^\]]*\]\()(https:\/\/[^)\s]+)(\))/g,
        (full, left, url, right) => {
          if (!isProxyableImageUrl(url)) return full;
          const opaque = registerOpaqueMediaUrl(url);
          return opaque ? `${left}${opaque}${right}` : full;
        },
      );
    }
    // Linked-image form: [![](https://…)caption](…)
    if (trimmed.includes("https://") && /\]\(https:\/\//i.test(trimmed)) {
      return trimmed.replace(
        /(\]\()(https:\/\/(?:i\.ibb\.co|ibb\.co|imgbb\.com|www\.imgbb\.com|parlamentum\.org|www\.parlamentum\.org|i\.hizliresim\.com)[^)\s]*)(\))/gi,
        (full, left, url, right) => {
          if (!isProxyableImageUrl(url)) return full;
          const opaque = registerOpaqueMediaUrl(url);
          return opaque ? `${left}${opaque}${right}` : full;
        },
      );
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => maskRemoteMediaUrls(item));
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = maskRemoteMediaUrls(v);
    }
    return out;
  }
  return value;
}

function extForType(type) {
  if (type === "image/png") return "png";
  if (type === "image/gif") return "gif";
  if (type === "image/webp") return "webp";
  return "jpg";
}

async function ensureCacheDir() {
  if (resolvedCacheDir) return resolvedCacheDir;
  for (const dir of CACHE_DIRS) {
    try {
      await mkdir(dir, { recursive: true });
      resolvedCacheDir = dir;
      return dir;
    } catch {
      /* try next */
    }
  }
  return "";
}

function memoryGet(key) {
  const hit = memory.get(key);
  if (!hit) return null;
  // Refresh LRU order.
  memory.delete(key);
  memory.set(key, hit);
  return hit;
}

function memorySet(key, entry) {
  if (memory.has(key)) memory.delete(key);
  memory.set(key, entry);
  while (memory.size > MEMORY_MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    memory.delete(oldest);
  }
}

async function removeCachePair(dir, key) {
  await Promise.allSettled([
    unlink(join(dir, `${key}.bin`)),
    unlink(join(dir, `${key}.json`)),
  ]);
}

async function listDiskEntries(dir) {
  const names = await readdir(dir).catch(() => []);
  /** @type {Array<{ key: string, at: number, type: string }>} */
  const entries = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const key = name.slice(0, -".json".length);
    if (!/^[a-f0-9]{64}$/i.test(key)) continue;
    try {
      const meta = JSON.parse(await readFile(join(dir, name), "utf8"));
      const at = Number(meta?.at) || 0;
      entries.push({ key, at, type: String(meta?.type || "") });
    } catch {
      await removeCachePair(dir, key);
    }
  }
  return entries;
}

async function pruneDiskCache(dir) {
  const now = Date.now();
  const entries = await listDiskEntries(dir);
  for (const entry of entries) {
    if (now - entry.at > DISK_TTL_MS || !ALLOWED_TYPES.has(entry.type)) {
      await removeCachePair(dir, entry.key);
    }
  }
  const remaining = (await listDiskEntries(dir)).sort((a, b) => a.at - b.at);
  while (remaining.length > DISK_MAX_ENTRIES) {
    const oldest = remaining.shift();
    if (!oldest) break;
    await removeCachePair(dir, oldest.key);
  }
}

async function diskGet(key) {
  const dir = await ensureCacheDir();
  if (!dir) return null;
  try {
    const metaRaw = await readFile(join(dir, `${key}.json`), "utf8");
    const meta = JSON.parse(metaRaw);
    if (!meta?.type || !meta?.at) return null;
    if (!ALLOWED_TYPES.has(String(meta.type))) {
      await removeCachePair(dir, key);
      return null;
    }
    if (Date.now() - Number(meta.at) > DISK_TTL_MS) {
      await removeCachePair(dir, key);
      return null;
    }
    const buf = await readFile(join(dir, `${key}.bin`));
    if (!buf.length || buf.length > MAX_BYTES) return null;
    if (!isSafeRasterBuffer(buf)) {
      await removeCachePair(dir, key);
      return null;
    }
    return { buf, type: String(meta.type), at: Number(meta.at) };
  } catch {
    return null;
  }
}

async function diskSet(key, entry) {
  const dir = await ensureCacheDir();
  if (!dir) return;
  diskWriteChain = diskWriteChain
    .then(async () => {
      try {
        await pruneDiskCache(dir);
        await writeFile(join(dir, `${key}.bin`), entry.buf);
        await writeFile(
          join(dir, `${key}.json`),
          JSON.stringify({
            type: entry.type,
            at: entry.at,
            ext: extForType(entry.type),
          }),
        );
        await pruneDiskCache(dir);
      } catch {
        /* cache is best-effort */
      }
    })
    .catch(() => {});
  await diskWriteChain;
}

function looksLikeMarkup(buf) {
  if (!buf || buf.length < 1) return true;
  // Skip UTF-8 BOM / leading whitespace, then reject XML/HTML/SVG.
  let i = 0;
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) i = 3;
  while (i < buf.length && (buf[i] === 0x20 || buf[i] === 0x09 || buf[i] === 0x0a || buf[i] === 0x0d)) {
    i += 1;
  }
  if (i >= buf.length) return true;
  if (buf[i] === 0x3c /* < */) return true;
  return false;
}

function sniffImageType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "image/png";
  }
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif";
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function isSafeRasterBuffer(buf) {
  if (looksLikeMarkup(buf)) return false;
  const sniffed = sniffImageType(buf);
  return Boolean(sniffed && ALLOWED_TYPES.has(sniffed));
}

function resolveSafeImageType(buf, headerType) {
  if (headerType === "image/svg+xml" || headerType.includes("svg")) return null;
  if (!isSafeRasterBuffer(buf)) return null;
  // Trust magic bytes over Content-Type to block type confusion.
  return sniffImageType(buf);
}

async function fetchRemoteImage(initialTarget) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    let current = initialTarget;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(current, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.1",
          "User-Agent": "newfoundland-empire-media/1.0",
        },
      });

      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        if (!location) return null;
        const next = parseProxyTarget(location, current);
        if (!next) return null;
        current = next;
        continue;
      }

      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length || buf.length > MAX_BYTES) return null;
      const headerType = (res.headers.get("content-type") || "")
        .toLowerCase()
        .split(";")[0]
        .trim();
      const type = resolveSafeImageType(buf, headerType);
      if (!type) return null;
      return { buf, type };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadCachedImage(target) {
  const key = cacheKey(target);

  const mem = memoryGet(key);
  if (mem) {
    if (!ALLOWED_TYPES.has(mem.type) || !isSafeRasterBuffer(mem.buf)) {
      memory.delete(key);
    } else {
      return { buf: mem.buf, type: mem.type, source: "memory" };
    }
  }

  const disk = await diskGet(key);
  if (disk) {
    memorySet(key, disk);
    return { buf: disk.buf, type: disk.type, source: "disk" };
  }

  let pending = inflight.get(key);
  if (!pending) {
    pending = (async () => {
      const remote = await fetchRemoteImage(target);
      if (!remote) return null;
      const entry = { buf: remote.buf, type: remote.type, at: Date.now() };
      memorySet(key, entry);
      void diskSet(key, entry);
      return remote;
    })().finally(() => {
      inflight.delete(key);
    });
    inflight.set(key, pending);
  }

  const fetched = await pending;
  if (!fetched) return null;
  return { ...fetched, source: "remote" };
}

export async function handleMediaProxyWeb(request) {
  let path = "";
  try {
    path = new URL(request.url).pathname;
  } catch {
    return null;
  }
  // /k/ is canonical; /u/ accepted as a legacy alias from older clients.
  const keyMatch = path.match(/^\/api\/media\/[ku]\/([a-f0-9]{64})$/i);
  if (path !== "/api/media" && !keyMatch) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  }

  await hydrateUrlKeys();

  // Opaque keys only — never accept a raw upstream URL from the browser.
  const key = keyMatch?.[1] || "";
  let target = resolveOpaqueMediaKey(key);
  if (!target) {
    // Cold / multi-instance hosts may not share /tmp registries — rebuild from
    // shipped feeds before giving up on a valid-looking key.
    const root = join(MODULE_DIR, "..");
    await warmOpaqueMediaFromDataRoot(root, { force: true });
    target = resolveOpaqueMediaKey(key);
  }
  if (!target) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const image = await loadCachedImage(target);
  if (!image) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return new Response(request.method === "HEAD" ? null : image.buf, {
    status: 200,
    headers: {
      "Content-Type": image.type,
      "Cache-Control": `public, max-age=${BROWSER_MAX_AGE}, stale-while-revalidate=${BROWSER_MAX_AGE * 7}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "X-Media-Cache": image.source,
    },
  });
}
