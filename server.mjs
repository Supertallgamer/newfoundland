import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { handleAdminApi } from "./server/adminSession.mjs";
import { createParlamentumApi } from "./server/parlamentumApi.mjs";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const dist = join(root, "dist");
const port = Number(process.env.PORT || 3947);
const handleParlamentum = createParlamentumApi(root);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function safeDistPath(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  const resolved = normalize(join(dist, clean));
  if (!resolved.startsWith(dist)) return null;
  return resolved;
}

async function sendFile(res, filePath) {
  const data = await readFile(filePath);
  res.statusCode = 200;
  res.setHeader("Content-Type", TYPES[extname(filePath)] || "application/octet-stream");
  res.end(data);
}

const server = createServer(async (req, res) => {
  try {
    if (await handleAdminApi(req, res, root)) return;
    if (await handleParlamentum(req, res)) return;

    const urlPath = req.url || "/";
    if (urlPath.startsWith("/api/")) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Not found" }));
      return;
    }

    let filePath = safeDistPath(urlPath === "/" ? "/index.html" : urlPath);
    if (!filePath) {
      res.statusCode = 400;
      res.end("Bad path");
      return;
    }

    try {
      await sendFile(res, filePath);
      return;
    } catch {
      /* SPA fallback */
    }

    await sendFile(res, join(dist, "index.html"));
  } catch (err) {
    console.error(err);
    res.statusCode = 500;
    res.end("Server error");
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`newfoundland-empire listening on ${port}`);
});
