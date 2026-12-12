export type DeviceLayout = "phone" | "tablet" | "desktop";

/** Phone &lt; 768, iPad/tablet 768–1180, desktop above. */
export function detectDeviceLayout(
  width = typeof window !== "undefined" ? window.innerWidth : 1200,
): DeviceLayout {
  if (width < 768) return "phone";
  if (width <= 1180) return "tablet";
  return "desktop";
}
