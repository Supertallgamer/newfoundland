#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildParliamentFromOverview } from "../server/parlamentumApi.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "server/data/parlamentum-politics.json");
const MEMBERS_OUT = resolve(
  ROOT,
  "server/data/parlamentum-politics-members.json",
);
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
    console.error("No Parlamentum token for politics sync");
    process.exit(1);
  }

  const res = await fetch(
    `${BASE}/api/politics/overview?stateId=${STATE_ID}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "User-Agent": "newfoundland-empire/1.0",
      },
    },
  );
  if (!res.ok) throw new Error(`politics overview → ${res.status}`);
  const full = await res.json();
  const payload = {
    source: "parlamentum-politics",
    syncedAt: new Date().toISOString(),
    stateId: STATE_ID,
    stateName: full.stateName || "Dominion of Newfoundland",
    congressSeats: full.congressSeats ?? 0,
    vacantSeats: full.vacantSeats ?? 0,
    parliament: full.parliament || [],
  };

  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  const members = buildParliamentFromOverview(payload);
  await writeFile(
    MEMBERS_OUT,
    `${JSON.stringify(members, null, 2)}\n`,
    "utf8",
  );
  console.log(
    `Wrote politics (${payload.parliament.length} parties, ${members.members.length} MPs) → ${OUT}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
