import { useState, type ReactNode } from "react";
import { proxiedMediaUrl } from "../lib/safeUrl";

type ExternalImageProps = {
  src: string;
  alt?: string;
  className?: string;
  loading?: "lazy" | "eager";
  /** Intrinsic width hint for layout (CSS still controls display size). */
  width?: number;
  /** Intrinsic height hint for layout (CSS still controls display size). */
  height?: number;
  /** Shown when the remote host fails (e.g. imgbb 503). */
  fallback?: ReactNode;
};

const IMGBB_HOSTS = ["ibb.co", "i.ibb.co", "imgbb.com", "www.imgbb.com"];

export function isImgbbUrl(src: string): boolean {
  try {
    const host = new URL(src, window.location.origin).hostname.toLowerCase();
    return IMGBB_HOSTS.includes(host);
  } catch {
    return /ibb\.co|imgbb\.com/i.test(src);
  }
}

/** Loads remote images via same-origin proxy when needed (no CORB). */
export function ExternalImage({
  src,
  alt = "",
  className,
  loading = "lazy",
  width = 1200,
  height = 800,
  fallback = null,
}: ExternalImageProps) {
  const proxied = proxiedMediaUrl(src);
  const [failed, setFailed] = useState(false);

  if (!proxied || failed) {
    return fallback ? <>{fallback}</> : null;
  }

  return (
    <img
      src={proxied}
      alt={alt}
      className={className}
      width={width}
      height={height}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
