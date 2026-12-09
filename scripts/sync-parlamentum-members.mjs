#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildMembersFromState } from "../server/parlamentumApi.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATE = resolve(ROOT, "server/data/parlamentum-state.json");
const OUT = resolve(ROOT, "server/data/parlamentum-members.json");

async function main() {
  let state;
  try {
    state = JSON.parse(await readFile(STATE, "utf8"));
  } catch {
    console.error("No parlamentum-state.json — run npm run sync:state first");
    process.exit(1);
  }

  const members = buildMembersFromState(state);
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(members, null, 2)}\n`, "utf8");
  console.log(`Wrote ${members.members.length} members → ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
