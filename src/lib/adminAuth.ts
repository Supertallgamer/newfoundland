export type AdminSession = {
  authenticated: boolean;
  configured: boolean;
  username?: string;
};

export const ADMIN_AUTH_EVENT = "nfld-empire-admin-auth-changed";

function notifyAuthChanged() {
  window.dispatchEvent(new Event(ADMIN_AUTH_EVENT));
  // Admin login also opens a citizen session — refresh citizen chrome.
  window.dispatchEvent(new Event("nfld-empire-citizen-auth-changed"));
}

export async function fetchAdminSession(): Promise<AdminSession> {
  try {
    const res = await fetch("/api/admin/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) {
      return { authenticated: false, configured: false };
    }
    return (await res.json()) as AdminSession;
  } catch {
    return { authenticated: false, configured: false };
  }
}

export async function loginAdmin(
  username: string,
  password: string,
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      username?: string;
      retryAfterSec?: number;
    };
    if (!res.ok) {
      const wait = data.retryAfterSec;
      const waitNote =
        typeof wait === "number" && wait > 0
          ? ` Try again in about ${Math.ceil(wait / 60)} minute(s).`
          : "";
      return {
        ok: false,
        error: `${data.error || "Wrong username or password."}${waitNote}`,
      };
    }
    notifyAuthChanged();
    return { ok: true, username: data.username || username.trim().toLowerCase() };
  } catch {
    return { ok: false, error: "Could not reach the admin service." };
  }
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch("/api/admin/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    /* ignore */
  }
  notifyAuthChanged();
}
