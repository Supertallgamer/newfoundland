import { fetchWithTimeout } from "./fetchWithTimeout";
import { proxiedMediaUrl, safeHttpUrl, safeMediaRef } from "./safeUrl";

export type NationalArticle = {
  id: string;
  title: string;
  body: string;
  summary: string;
  coverUrl: string | null;
  topics: string[];
  createdAt: string;
  author: string | null;
  views: number;
  likes: number;
  newspaper: { id: string; name: string };
  sourceUrl: string;
};

export type NationalNewsFeed = {
  source: string;
  paperId: string;
  paperName: string;
  label: string;
  syncedAt: string;
  articles: NationalArticle[];
};

async function readJsonFeed(url: string): Promise<NationalNewsFeed | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: "no-store" }, 8_000);
    if (!res.ok) return null;
    const data = (await res.json()) as NationalNewsFeed;
    if (!data || !Array.isArray(data.articles)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function fetchNationalNews(): Promise<NationalNewsFeed> {
  // API only — masks upstream image URLs before they reach the browser.
  const live = await readJsonFeed("/api/national-news");
  if (live) return live;
  throw new Error("National news could not be loaded");
}

export async function fetchNationalArticle(
  id: string,
): Promise<{ paperName: string; label: string; article: NationalArticle }> {
  try {
    const live = await fetchWithTimeout(
      `/api/national-news/${encodeURIComponent(id)}`,
      { cache: "no-store" },
      8_000,
    );
    if (live.ok) {
      const data = await live.json();
      if (data?.article) return data;
    }
  } catch {
    /* fall through to cache */
  }

  const feed = await fetchNationalNews();
  const article = feed.articles.find((a) => a.id === id);
  if (!article) {
    throw new Error("Article not found");
  }
  return {
    paperName: feed.paperName,
    label: feed.label,
    article,
  };
}

export function formatNewsDate(iso: string): string {
  try {
    const d = new Date(iso);
    const date = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })
      .format(d)
      .toUpperCase();
    const time = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
    return `${date} AT ${time}`;
  } catch {
    return iso.slice(0, 10);
  }
}

/** Date-only label for compact home cards (matches mockup). */
export function formatNewsDateShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** Plain teaser text for cards — strips markdown links/images/emphasis. */
export function plainNewsSummary(raw: string | null | undefined): string {
  if (!raw) return "";
  const lines = String(raw)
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
        .trim(),
    )
    .filter((line) => line && !/^text$/i.test(line) && line.length > 40);

  const joined = lines.join(" ").replace(/\s+/g, " ").trim();
  if (joined) return joined;
  return String(raw)
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]*)\]\(([^)]+)\)/g, "$1")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function safeMarkdownUrl(raw: string): string | null {
  return safeHttpUrl(raw.trim());
}

function displayImageUrl(raw: string): string | null {
  const trimmed = String(raw || "").trim();
  if (/^\/api\/media\/k\/[a-f0-9]{64}$/i.test(trimmed)) return trimmed;
  const safe = safeMarkdownUrl(trimmed);
  if (!safe) return null;
  // Never fall back to a raw remote URL in the document.
  return proxiedMediaUrl(safe);
}

function normalizeUrlKey(raw: string | null | undefined): string | null {
  const safe = raw ? safeMarkdownUrl(raw) : null;
  if (!safe) return null;
  try {
    const url = new URL(safe);
    url.hash = "";
    return url.href.replace(/\/$/, "").toLowerCase();
  } catch {
    return safe.toLowerCase();
  }
}

function extractImageUrls(markdown: string): string[] {
  const urls: string[] = [];
  const re = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markdown))) {
    const safe = safeMediaRef(match[1]);
    if (safe) urls.push(safe);
  }
  return urls;
}

/** Cover for cards: official cover, else first image embedded in the body. */
export function articleCoverUrl(
  article: Pick<NationalArticle, "coverUrl" | "body">,
): string | null {
  const cover = safeMediaRef(article.coverUrl);
  if (cover) return proxiedMediaUrl(cover) || cover;
  const fromBody = extractImageUrls(article.body || "")[0] || null;
  return fromBody ? proxiedMediaUrl(fromBody) || safeMediaRef(fromBody) : null;
}

/** True when the cover is already embedded in the article body. */
export function coverDuplicatedInBody(
  coverUrl: string | null | undefined,
  body: string,
): boolean {
  const coverKey = normalizeUrlKey(coverUrl);
  if (!coverKey) return false;
  return extractImageUrls(body).some(
    (url) => normalizeUrlKey(url) === coverKey,
  );
}

function figureHtml(src: string, alt: string, centered = false): string {
  const cls = centered ? "news-figure news-figure-center" : "news-figure";
  const display = displayImageUrl(src) || src;
  // No event-handler attributes — only escaped src/alt reach the DOM.
  return `<figure class="${cls}"><img src="${escapeAttr(display)}" alt="${escapeHtml(alt)}" width="1200" height="800" loading="lazy" referrerpolicy="no-referrer" /></figure>`;
}

const HERALD_ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "em",
  "a",
  "figure",
  "img",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "span",
]);

/** Drop whole dangerous elements (and their contents) before the allowlist pass. */
function stripDangerousHeraldBlocks(html: string): string {
  let out = String(html || "");
  out = out.replace(/<!--[\s\S]*?-->/g, "");
  out = out.replace(/\u0000/g, "");
  // Remove high-risk containers entirely so nested markup cannot survive.
  out = out.replace(
    /<(script|style|iframe|object|embed|form|textarea|svg|math|link|meta|base|noscript|template)(\s[^>]*)?>[\s\S]*?<\/\1\s*>/gi,
    "",
  );
  out = out.replace(
    /<(script|style|iframe|object|embed|form|textarea|svg|math|link|meta|base|noscript|template)(\s[^>]*)?\/?>/gi,
    "",
  );
  return out;
}

function isSafeHeraldHref(raw: string): string | null {
  const safe = safeMarkdownUrl(raw);
  if (!safe) return null;
  try {
    const url = new URL(safe);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function isSafeHeraldImgSrc(raw: string): string | null {
  const trimmed = String(raw || "").trim();
  if (/^\/api\/media\/k\/[a-f0-9]{64}$/i.test(trimmed)) return trimmed;
  if (/^\/assets\/[a-zA-Z0-9._/-]+$/i.test(trimmed)) return trimmed;
  const display = displayImageUrl(trimmed);
  if (display && (display.startsWith("/api/media/") || display.startsWith("/assets/"))) {
    return display;
  }
  // Never leave a raw remote URL in injected HTML.
  return null;
}

/** Final pass: only keep a fixed tag/attr allowlist so raw HTML cannot execute. */
function sanitizeHeraldHtml(html: string): string {
  const cleaned = stripDangerousHeraldBlocks(html).replace(
    /<\/?([a-zA-Z0-9]+)(\s[^>]*)?>/g,
    (full, tagName: string, attrs = "") => {
      const tag = tagName.toLowerCase();
      const closing = full.startsWith("</");
      if (!HERALD_ALLOWED_TAGS.has(tag)) return "";
      if (closing) return `</${tag}>`;
      if (tag === "br") return "<br />";

      const kept: string[] = [];
      const attrRe =
        /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g;
      let match: RegExpExecArray | null;
      while ((match = attrRe.exec(attrs))) {
        const name = match[1].toLowerCase();
        const value = match[3] ?? match[4] ?? match[5] ?? "";
        if (
          name.startsWith("on") ||
          name === "style" ||
          name === "srcdoc" ||
          name === "xlink:href" ||
          (name.includes("href") && name !== "href")
        ) {
          continue;
        }
        if (tag === "a") {
          if (name === "href") {
            const safe = isSafeHeraldHref(value);
            if (!safe) continue;
            kept.push(`href="${escapeAttr(safe)}"`);
            kept.push('target="_blank"', 'rel="noreferrer noopener"');
          } else if (name === "class") {
            kept.push(
              `class="${escapeAttr(value.replace(/[^a-zA-Z0-9 _-]/g, ""))}"`,
            );
          }
          continue;
        }
        if (tag === "img") {
          if (name === "src") {
            const safe = isSafeHeraldImgSrc(value);
            if (!safe) continue;
            kept.push(`src="${escapeAttr(safe)}"`);
          } else if (name === "alt") {
            kept.push(`alt="${escapeAttr(value)}"`);
          } else if (
            (name === "width" || name === "height") &&
            /^\d{1,5}$/.test(value)
          ) {
            kept.push(`${name}="${value}"`);
          } else if (name === "loading" && value === "lazy") {
            kept.push('loading="lazy"');
          } else if (name === "referrerpolicy" && value === "no-referrer") {
            kept.push('referrerpolicy="no-referrer"');
          } else if (name === "class") {
            kept.push(
              `class="${escapeAttr(value.replace(/[^a-zA-Z0-9 _-]/g, ""))}"`,
            );
          }
          continue;
        }
        if (
          (tag === "p" ||
            tag === "span" ||
            tag === "figure" ||
            tag === "blockquote" ||
            tag === "h2" ||
            tag === "h3" ||
            tag === "h4") &&
          name === "class"
        ) {
          kept.push(
            `class="${escapeAttr(value.replace(/[^a-zA-Z0-9 _-]/g, ""))}"`,
          );
        }
      }

      // Drop images/links that lost their required safe URL.
      if (tag === "img" && !kept.some((a) => a.startsWith("src="))) return "";
      if (tag === "img") {
        if (!kept.some((a) => a.startsWith("width="))) kept.push('width="1200"');
        if (!kept.some((a) => a.startsWith("height="))) kept.push('height="800"');
        if (!kept.some((a) => a.startsWith("loading="))) {
          kept.push('loading="lazy"');
        }
        if (!kept.some((a) => a.startsWith("referrerpolicy="))) {
          kept.push('referrerpolicy="no-referrer"');
        }
      }
      if (tag === "a" && !kept.some((a) => a.startsWith("href="))) {
        return "";
      }
      return kept.length ? `<${tag} ${kept.join(" ")}>` : `<${tag}>`;
    },
  );

  // Belt-and-braces: reject any residual handler / javascript URL text.
  if (
    /\son[a-z]+\s*=/i.test(cleaned) ||
    /javascript\s*:/i.test(cleaned) ||
    /<\s*(script|iframe|object|embed|svg)\b/i.test(cleaned)
  ) {
    return escapeHtml(cleaned.replace(/<[^>]*>/g, ""));
  }
  return cleaned;
}

function expandSafeTokens(work: string, tokens: string[]): string {
  // Nested keeps (image inside a link) need repeated passes.
  let out = work;
  for (let pass = 0; pass < tokens.length + 1; pass++) {
    let next = out;
    for (let i = tokens.length - 1; i >= 0; i--) {
      next = next.replaceAll(`%%SAFE${i}%%`, tokens[i]);
    }
    if (next === out) break;
    out = next;
  }
  return out;
}

function inlineMarkdown(text: string, skipImages: Set<string>): string {
  // Escape the whole string first so raw author HTML never reaches the DOM.
  const tokens: string[] = [];
  const keep = (html: string) => {
    const id = `%%SAFE${tokens.length}%%`;
    tokens.push(html);
    return id;
  };

  let work = escapeHtml(text);

  // Parlamentum pattern: [![alt](img)Optional caption](href)
  // Caption may sit between the image close and the outer link close.
  work = work.replace(
    /\[!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)([^\]]*)\]\(([^)\s]+)\)/g,
    (_m, alt: string, src: string, caption: string, href: string) => {
      const safeSrc = safeMarkdownUrl(src);
      const safeHref = safeMarkdownUrl(href);
      const key = safeSrc ? normalizeUrlKey(safeSrc) : null;
      const skip = Boolean(key && skipImages.has(key));
      const fig =
        safeSrc && !skip ? figureHtml(safeSrc, alt || "") : "";
      const label = caption.trim();
      if (!safeHref) {
        return keep(`${fig}${label}`);
      }
      if (!fig && !label) return "";
      if (!fig) {
        return keep(
          `<a href="${escapeAttr(safeHref)}" target="_blank" rel="noreferrer">${label}</a>`,
        );
      }
      if (!label) {
        return keep(
          `<a class="news-inline-image-link" href="${escapeAttr(safeHref)}" target="_blank" rel="noreferrer">${fig}</a>`,
        );
      }
      return keep(
        `<a class="news-inline-image-link news-linked-media" href="${escapeAttr(safeHref)}" target="_blank" rel="noreferrer">${fig}<span class="news-linked-caption">${label}</span></a>`,
      );
    },
  );

  work = work.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g,
    (_m, alt: string, src: string) => {
      const safeSrc = safeMarkdownUrl(src);
      if (!safeSrc) return "";
      const key = normalizeUrlKey(safeSrc);
      if (key && skipImages.has(key)) return "";
      return keep(figureHtml(safeSrc, alt || ""));
    },
  );

  work = work.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, href) => {
    const safe = safeMarkdownUrl(href);
    if (!safe) return label;
    return keep(
      `<a href="${escapeAttr(safe)}" target="_blank" rel="noreferrer">${label}</a>`,
    );
  });

  work = work.replace(/\*\*([^*]+)\*\*/g, (_m, inner) =>
    keep(`<strong>${inner}</strong>`),
  );
  work = work.replace(
    /(^|[^*])\*([^*\n]+)\*(?!\*)/g,
    (_m, lead, inner) => `${lead}${keep(`<em>${inner}</em>`)}`,
  );
  work = work.replace(/_([^_\n]+)_/g, (_m, inner) => keep(`<em>${inner}</em>`));

  return expandSafeTokens(work, tokens);
}

function renderBlock(
  raw: string,
  skipImages: Set<string>,
  centered = false,
): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "&nbsp;" || trimmed === "\u00a0") {
    return "";
  }

  // Directive leftovers
  if (/^:{3,}\w*$/.test(trimmed) || trimmed === ":::") return "";
  // Editor chrome sometimes left as a lone "Text" label above the body.
  if (/^\*\*Text\*\*$/i.test(trimmed) || /^Text$/i.test(trimmed)) return "";

  // Headings
  const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
  if (heading) {
    const level = heading[1].length;
    return `<h${level + 1} class="news-subhead">${inlineMarkdown(heading[2], skipImages)}</h${level + 1}>`;
  }

  // Blockquote block
  if (/^>\s?/m.test(trimmed) && trimmed.split("\n").every((l) => !l.trim() || l.trim().startsWith(">"))) {
    const quote = trimmed
      .split("\n")
      .map((line) => line.replace(/^>\s?/, ""))
      .join("\n")
      .trim();
    return `<blockquote class="news-quote">${inlineMarkdown(quote, skipImages).replace(/\n/g, "<br />")}</blockquote>`;
  }

  // Image-only paragraph
  const imageOnly = trimmed.match(
    /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/,
  );
  if (imageOnly) {
    const safe = safeMarkdownUrl(imageOnly[2]);
    if (!safe) return "";
    const key = normalizeUrlKey(safe);
    if (key && skipImages.has(key)) return "";
    return figureHtml(safe, imageOnly[1] || "", centered);
  }

  // [![alt](img)Optional caption](href) — common Parlamentum press markup
  const linkedImageOnly = trimmed.match(
    /^\[!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)([^\]]*)\]\(([^)\s]+)\)$/,
  );
  if (linkedImageOnly) {
    const safeSrc = safeMarkdownUrl(linkedImageOnly[2]);
    const safeHref = safeMarkdownUrl(linkedImageOnly[4]);
    const caption = linkedImageOnly[3].trim();
    const key = safeSrc ? normalizeUrlKey(safeSrc) : null;
    const skip = Boolean(key && skipImages.has(key));
    const fig = safeSrc && !skip ? figureHtml(safeSrc, linkedImageOnly[1] || "", centered) : "";
    if (!safeHref) return `${fig}${caption ? inlineMarkdown(caption, skipImages) : ""}`;
    if (!fig && caption) {
      return `<p><a href="${escapeAttr(safeHref)}" target="_blank" rel="noreferrer">${escapeHtml(caption)}</a></p>`;
    }
    if (!fig) return "";
    if (!caption) {
      return `<a class="news-inline-image-link" href="${escapeAttr(safeHref)}" target="_blank" rel="noreferrer">${fig}</a>`;
    }
    return `<a class="news-inline-image-link news-linked-media" href="${escapeAttr(safeHref)}" target="_blank" rel="noreferrer">${fig}<span class="news-linked-caption">${escapeHtml(caption)}</span></a>`;
  }

  const inner = inlineMarkdown(trimmed, skipImages).replace(/\n/g, "<br />");
  if (!inner.replace(/<[^>]+>/g, "").trim() && !inner.includes("<figure")) {
    return inner.includes("<figure") ? inner : "";
  }
  if (inner.startsWith("<figure") || inner.startsWith("<a class=\"news-inline-image-link\"")) {
    return inner;
  }
  const cls = centered ? " class=\"news-center\"" : "";
  return `<p${cls}>${inner}</p>`;
}

/** Remove raw HTML/script from Herald markdown before any rendering. */
function stripRawHtml(markdown: string): string {
  return String(markdown || "")
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "")
    .replace(/<\s*style\b[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, "")
    .replace(/<\s*iframe\b[^>]*>[\s\S]*?<\s*\/\s*iframe\s*>/gi, "")
    .replace(/<\s*object\b[^>]*>[\s\S]*?<\s*\/\s*object\s*>/gi, "")
    .replace(/<\s*embed\b[^>]*\/?>/gi, "")
    .replace(/<\s*link\b[^>]*\/?>/gi, "")
    .replace(/<\s*meta\b[^>]*\/?>/gi, "")
    .replace(/on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/<\/?[a-zA-Z][^>]*>/g, "");
}

/**
 * Herald / Parlamentum body → HTML.
 * Supports bold, italics, links, images, quotes, headings, and :::center blocks.
 * skipImageUrls avoids repeating the cover image already shown as the hero.
 * Raw HTML is stripped, then the remaining text is escaped before markdown → HTML.
 */
export function renderHeraldBody(
  markdown: string,
  options?: { skipImageUrls?: Array<string | null | undefined> },
): string {
  const skipImages = new Set(
    (options?.skipImageUrls || [])
      .map((url) => normalizeUrlKey(url))
      .filter((url): url is string => Boolean(url)),
  );

  // Normalize NBSP markers and center directives into parseable chunks.
  let text = stripRawHtml(markdown)
    .replace(/\r\n/g, "\n")
    .replace(/&nbsp;/gi, " ");
  text = text.replace(
    /:::center\s*\n([\s\S]*?)\n:::/g,
    (_m, inner: string) => `\n\n%%CENTER_START%%\n${inner.trim()}\n%%CENTER_END%%\n\n`,
  );
  // Lone opening :::center without close — treat following image block as centered.
  text = text.replace(/:::center\s*\n/g, "\n\n%%CENTER_START%%\n");
  text = text.replace(/\n:::\s*(?=\n|$)/g, "\n%%CENTER_END%%\n");

  const chunks = text.split(/\n{2,}/);
  const out: string[] = [];
  let centering = false;

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    if (trimmed === "%%CENTER_START%%") {
      centering = true;
      continue;
    }
    if (trimmed === "%%CENTER_END%%") {
      centering = false;
      continue;
    }

    let body = trimmed;
    let localCenter = centering;
    if (body.includes("%%CENTER_START%%")) {
      localCenter = true;
      body = body.replace(/%%CENTER_START%%/g, "").trim();
    }
    if (body.includes("%%CENTER_END%%")) {
      body = body.replace(/%%CENTER_END%%/g, "").trim();
      const html = renderBlock(body, skipImages, true);
      if (html) out.push(html);
      centering = false;
      continue;
    }

    const html = renderBlock(body, skipImages, localCenter);
    if (html) out.push(html);
  }

  return sanitizeHeraldHtml(out.join(""));
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replaceAll("'", "&#39;");
}
