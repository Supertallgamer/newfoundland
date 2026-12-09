import { DEFAULT_CONTENT, type SiteContent } from "../data/defaultContent";

export const CONTENT_STORAGE_KEY = "nfld-empire-content-v2";
const KEY = CONTENT_STORAGE_KEY;

const LEGACY_LOCAL_BODIES: Record<string, string> = {
  about:
    "Official pages for the royal family and imperial institutions. Content can be updated in Admin during local testing.",
  citizenship:
    "Citizenship guidance will be editable from Admin. For now this is a local placeholder page for the royal Newfoundland site.",
};

export function loadContent(): SiteContent {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem("nfld-empire-content-v1");
    if (!raw) return structuredClone(DEFAULT_CONTENT);
    const parsed = JSON.parse(raw) as Partial<SiteContent> & {
      adminUsername?: string;
      adminPassword?: string;
    };
    // Drop any legacy client-side credentials that may still sit in storage.
    delete parsed.adminUsername;
    delete parsed.adminPassword;
    const pages = {
      ...structuredClone(DEFAULT_CONTENT.pages),
      ...(parsed.pages || {}),
    };
    // Replace old "local" draft copy with the hosted defaults when untouched.
    for (const [id, legacyBody] of Object.entries(LEGACY_LOCAL_BODIES)) {
      if (pages[id]?.body === legacyBody && DEFAULT_CONTENT.pages[id]) {
        pages[id] = { ...pages[id], body: DEFAULT_CONTENT.pages[id].body };
      }
    }
    return {
      ...structuredClone(DEFAULT_CONTENT),
      ...parsed,
      pages,
    };
  } catch {
    return structuredClone(DEFAULT_CONTENT);
  }
}

export function saveContent(content: SiteContent) {
  localStorage.setItem(KEY, JSON.stringify(content));
}

export function resetContent() {
  localStorage.removeItem(KEY);
  localStorage.removeItem("nfld-empire-content-v1");
  return structuredClone(DEFAULT_CONTENT);
}
