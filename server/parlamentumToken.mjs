import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(MODULE_DIR, "..");

function tokenPaths(root) {
  return [
    resolve(root || APP_ROOT, ".parlamentum-token"),
    resolve(APP_ROOT, ".parlamentum-token"),
    "/tmp/parl-token.txt",
  ];
}

/** Decode JWT exp without verifying signature (Parlamentum session tokens). */
export function decodeJwtExp(token) {
  try {
    const part = String(token || "").split(".")[1];
    if (!part) return null;
    const json = Buffer.from(part, "base64url").toString("utf8");
    const payload = JSON.parse(json);
    const exp = Number(payload?.exp);
    return Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

export function tokenStatus(token) {
  if (!token) {
    return { present: false, valid: false, exp: null, expiresAt: null };
  }
  const exp = decodeJwtExp(token);
  if (!exp) {
    return { present: true, valid: true, exp: null, expiresAt: null };
  }
  const expiresAt = new Date(exp * 1000).toISOString();
  const valid = Date.now() < exp * 1000 - 60_000; // 1 min skew
  return { present: true, valid, exp, expiresAt };
}

async function readFirstExisting(paths) {
  for (const path of paths) {
    try {
      const token = (await readFile(path, "utf8")).trim();
      if (token) return { token, path };
    } catch {
      /* next */
    }
  }
  return null;
}

/**
 * Prefer a non-expired on-disk override, then env, then any disk token.
 * Agent writes `.parlamentum-token` so serverless hosts that keep the file
 * (or a long-lived Node process) pick it up without redeploy.
 */
export async function resolveParlamentumToken(root = process.cwd()) {
  const disk = await readFirstExisting(tokenPaths(root));
  const envToken = process.env.PARLAMENTUM_TOKEN?.trim() || null;

  if (disk?.token) {
    const diskStatus = tokenStatus(disk.token);
    if (diskStatus.valid) return disk.token;
    if (!envToken) return disk.token;
    const envStatus = tokenStatus(envToken);
    if (envStatus.valid) return envToken;
    // both expired/unknown — prefer fresher exp
    if ((diskStatus.exp || 0) >= (envStatus.exp || 0)) return disk.token;
    return envToken;
  }

  return envToken;
}

export async function writeParlamentumToken(token, root = process.cwd()) {
  const cleaned = String(token || "").trim();
  if (!cleaned || cleaned.split(".").length !== 3) {
    throw new Error("Token must look like a JWT (three dot-separated parts).");
  }
  const status = tokenStatus(cleaned);
  if (status.exp && !status.valid) {
    throw new Error(`Token already expired (${status.expiresAt}).`);
  }

  // Always bind for this process first (serverless file writes are ephemeral).
  process.env.PARLAMENTUM_TOKEN = cleaned;

  const targets = [
    "/tmp/parl-token.txt",
    resolve("/tmp", "newfoundland-parlamentum-token"),
    resolve(root || APP_ROOT, ".parlamentum-token"),
  ];
  for (const path of targets) {
    try {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, `${cleaned}\n`, "utf8");
    } catch {
      /* best-effort on read-only hosts like Vercel */
    }
  }
  return status;
}

export async function parlamentumTokenProbe(root = process.cwd()) {
  const token = await resolveParlamentumToken(root);
  const status = tokenStatus(token);
  let apiOk = null;
  if (token && status.valid !== false) {
    try {
      const res = await fetch("https://parlamentum.org/api/me", {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      apiOk = res.ok;
      if (!res.ok && res.status === 401) {
        return { ...status, present: true, valid: false, apiOk: false };
      }
    } catch {
      apiOk = null;
    }
  }
  return { ...status, apiOk };
}
