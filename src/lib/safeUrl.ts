/** Only allow http(s) absolute or same-origin relative URLs. */
export function safeHttpUrl(
  raw: string | null | undefined,
): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(
      trimmed,
      typeof window !== "undefined" ? window.location.origin : "http://localhost",
    );
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.href;
  } catch {
    return null;
  }
}

export const OPAQUE_MEDIA = /^\/api\/media\/k\/[a-f0-9]{64}$/i;

/** Opaque media path or safe http(s) URL. */
export function safeMediaRef(
  raw: string | null | undefined,
): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (OPAQUE_MEDIA.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/assets/")) return trimmed;
  return safeHttpUrl(trimmed);
}

/**
 * Browser-facing media src. Upstream hosts stay on the server — never put a
 * remote URL into a fetch/img query string.
 */
export function proxiedMediaUrl(
  raw: string | null | undefined,
): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (OPAQUE_MEDIA.test(trimmed)) return trimmed;

  // Same-origin absolute → path only.
  try {
    const url = new URL(
      trimmed,
      typeof window !== "undefined" ? window.location.origin : "http://localhost",
    );
    if (
      typeof window !== "undefined" &&
      url.origin === window.location.origin &&
      OPAQUE_MEDIA.test(url.pathname)
    ) {
      return url.pathname;
    }
    if (
      typeof window !== "undefined" &&
      url.origin === window.location.origin &&
      url.pathname.startsWith("/assets/")
    ) {
      return url.pathname;
    }
  } catch {
    /* fall through */
  }

  // Local asset paths are fine to show.
  if (trimmed.startsWith("/assets/")) return trimmed;

  // Raw remote URLs are not exposed to the network panel via /api/media?u=.
  // The server rewrites feeds to opaque /api/media/k/… keys before the client
  // sees them; anything still remote here is dropped.
  return null;
}
