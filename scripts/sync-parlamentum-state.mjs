#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "server/data/parlamentum-state.json");
const STATE_ID = "cmvtaocwz9jbr9nz5x0msznat";
const BASE = "https://parlamentum.org";

async function resolveToken() {
  if (process.env.PARLAMENTUM_TOKEN?.trim()) {
    return process.env.PARLAMENTUM_TOKEN.trim();
  }
  for (const path of [
    process.env.PARLAMENTUM_TOKEN_FILE,
    "/tmp/parl-token.txt",
    resolve(ROOT, ".parlamentum-token"),
  ].filter(Boolean)) {
    try {
      const token = (await readFile(path, "utf8")).trim();
      if (token) return token;
    } catch {
      /* next */
    }
  }
  return null;
}

async function main() {
  const token = await resolveToken();
  if (!token) {
    console.error("No Parlamentum token found");
    process.exit(1);
  }
  const res = await fetch(`${BASE}/api/states/${STATE_ID}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`state ${res.status}`);
  const full = await res.json();
  const payload = {
    source: "parlamentum-state",
    syncedAt: new Date().toISOString(),
    id: full.id,
    name: full.name,
    government: full.government,
    ideology: full.ideology ?? null,
    congressSeats: full.congressSeats ?? 0,
    partyCount: full.partyCount ?? 0,
    flagUrl: full.flagUrl
      ? full.flagUrl.startsWith("http")
        ? full.flagUrl
        : `${BASE}${full.flagUrl}`
      : null,
    president: full.president || null,
    ministers: full.ministers || [],
    regions: (full.regions || []).map((r) => ({
      id: r.id,
      name: r.name,
      residents: r.residents ?? 0,
      autonomy: r.autonomy
        ? {
            since: r.autonomy.since,
            governor: r.autonomy.governor || null,
          }
        : null,
    })),
    elections: full.elections || null,
    capital: full.capital || null,
    citizenCount: full.citizenCount ?? null,
  };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`Wrote state → ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
