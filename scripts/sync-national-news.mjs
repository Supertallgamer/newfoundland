#!/usr/bin/env node
/**
 * Pulls articles from The Newfoundland Evening Herald (Parlamentum press API)
 * into server/data/national-news.json for the empire site.
 *
 * Auth: PARLAMENTUM_TOKEN env, or a one-line token file at
 * PARLAMENTUM_TOKEN_FILE (default /tmp/parl-token.txt when present).
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "server/data/national-news.json");
const PAPER_ID = "cmv3so5aq1z4a9k12rnpv195m";
const PAPER_NAME = "The Newfoundland Evening Herald";
const BASE = "https://parlamentum.org";

async function resolveToken() {
  if (process.env.PARLAMENTUM_TOKEN?.trim()) {
    return process.env.PARLAMENTUM_TOKEN.trim();
  }
  const candidates = [
    process.env.PARLAMENTUM_TOKEN_FILE,
    "/tmp/parl-token.txt",
    resolve(ROOT, ".parlamentum-token"),
  ].filter(Boolean);
  for (const path of candidates) {
    try {
      const raw = await readFile(path, "utf8");
      const token = raw.trim();
      if (token) return token;
    } catch {
      /* try next */
    }
  }
  return null;
}

async function api(token, path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "User-Agent": "newfoundland-empire-national-news/1.0",
    },
  });
  if (!res.ok) {
    throw new Error(`${path} → ${res.status} ${res.statusText}`);
  }
  return res.json();
}

function summarize(body) {
  if (!body) return "";
  return body
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

async function main() {
  const token = await resolveToken();
  if (!token) {
    console.error(
      "No Parlamentum token. Set PARLAMENTUM_TOKEN or place a token in /tmp/parl-token.txt",
    );
    process.exit(1);
  }

  const list = await api(token, `/api/press/newspapers/${PAPER_ID}/articles`);
  const summaries = Array.isArray(list) ? list : list.articles || [];
  const concurrency = 8;
  const articles = [];
  let cursor = 0;

  async function worker() {
    while (cursor < summaries.length) {
      const item = summaries[cursor++];
      const full = await api(token, `/api/press/articles/${item.id}`);
      articles.push({
        id: full.id,
        title: full.title,
        body: full.body || "",
        summary: summarize(full.body || item.title),
        coverUrl: full.coverUrl || null,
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
      });
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, summaries.length || 1) }, () =>
      worker(),
    ),
  );

  articles.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const payload = {
    source: "parlamentum-press",
    paperId: PAPER_ID,
    paperName: PAPER_NAME,
    label: "National News",
    syncedAt: new Date().toISOString(),
    articles,
  };

  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`Wrote ${articles.length} articles → ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
