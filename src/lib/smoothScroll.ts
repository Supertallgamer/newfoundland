import type { MouseEvent } from "react";

const HEADER_OFFSET = 88;
/** Constant travel speed — one pace the whole way. */
const PX_PER_MS = 1.35;

let activeFrame = 0;

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function animateScrollTo(targetY: number): void {
  if (activeFrame) {
    window.cancelAnimationFrame(activeFrame);
    activeFrame = 0;
  }

  const startY = window.scrollY;
  const distance = targetY - startY;
  if (Math.abs(distance) < 2) return;

  if (prefersReducedMotion()) {
    window.scrollTo(0, targetY);
    return;
  }

  const duration = Math.min(1400, Math.max(350, Math.abs(distance) / PX_PER_MS));
  const start = performance.now();

  function frame(now: number) {
    const progress = Math.min(1, (now - start) / duration);
    // Linear: same speed from start to finish.
    window.scrollTo(0, startY + distance * progress);
    if (progress < 1) {
      activeFrame = window.requestAnimationFrame(frame);
    } else {
      activeFrame = 0;
    }
  }

  activeFrame = window.requestAnimationFrame(frame);
}

export function scrollToHash(
  hash: string,
  options?: { instant?: boolean },
): boolean {
  const id = hash.replace(/^#/, "");
  if (!id) return false;
  const el = document.getElementById(id);
  if (!el) return false;

  const top =
    el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET;
  const y = Math.max(0, top);
  if (options?.instant || prefersReducedMotion()) {
    if (activeFrame) {
      window.cancelAnimationFrame(activeFrame);
      activeFrame = 0;
    }
    window.scrollTo(0, y);
    return true;
  }
  animateScrollTo(y);
  return true;
}

/** Animate to in-page targets instead of teleporting. */
export function handleSmoothAnchorClick(
  event: MouseEvent<HTMLAnchorElement>,
): void {
  const href = event.currentTarget.getAttribute("href");
  if (!href || !href.includes("#")) return;

  const url = new URL(href, window.location.origin);
  if (url.origin !== window.location.origin) return;

  const hash = url.hash;
  if (!hash || hash === "#") return;

  const onHome = window.location.pathname === "/";
  const targetHome = url.pathname === "/" || url.pathname === "";

  if (targetHome && onHome) {
    event.preventDefault();
    event.stopPropagation();
    if (window.location.hash !== hash) {
      history.pushState(null, "", hash);
    }
    scrollToHash(hash);
  }
}
