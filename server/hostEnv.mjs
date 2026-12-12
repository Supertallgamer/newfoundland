/**
 * Published-host detection.
 * The hosting platform may inject env vars with vendor-prefixed names;
 * keep those reads here so the rest of the app can stay name-agnostic.
 */
export function isPublishedHost() {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.CURSOR_APP_SLUG?.trim()) ||
    Boolean(process.env.CURSOR_APP_ID?.trim())
  );
}

export function publishedAppId() {
  return process.env.CURSOR_APP_ID?.trim() || "";
}
