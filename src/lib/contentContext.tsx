import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SiteContent } from "../data/defaultContent";
import {
  CONTENT_STORAGE_KEY,
  loadContent,
  saveContent,
} from "./contentStore";

type ContentContextValue = {
  content: SiteContent;
  setContent: (next: SiteContent) => void;
  /** Update live site immediately and persist — no refresh needed. */
  applyContent: (next: SiteContent) => void;
};

const ContentContext = createContext<ContentContextValue | null>(null);

export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContentState] = useState<SiteContent>(() => loadContent());

  const setContent = useCallback((next: SiteContent) => {
    setContentState(next);
  }, []);

  const applyContent = useCallback((next: SiteContent) => {
    setContentState(next);
    saveContent(next);
  }, []);

  // Pick up admin edits from other tabs without a refresh.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (
        event.key &&
        event.key !== CONTENT_STORAGE_KEY &&
        event.key !== "nfld-empire-content-v1"
      ) {
        return;
      }
      setContentState(loadContent());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const value = useMemo(
    () => ({ content, setContent, applyContent }),
    [content, setContent, applyContent],
  );

  return (
    <ContentContext.Provider value={value}>{children}</ContentContext.Provider>
  );
}

export function useSiteContent() {
  const ctx = useContext(ContentContext);
  if (!ctx) {
    throw new Error("useSiteContent must be used within ContentProvider");
  }
  return ctx;
}
