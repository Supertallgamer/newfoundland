export type CitizenStatus = "pending" | "approved" | "rejected";

export type StaffRole = "admin" | "developer";

export type Citizen = {
  id: string;
  username: string;
  displayName: string;
  status: CitizenStatus;
  staffRole?: StaffRole;
  isStaff?: boolean;
};

export type CitizenSession = {
  authenticated: boolean;
  citizen?: Citizen;
};

export const CITIZEN_AUTH_EVENT = "nfld-empire-citizen-auth-changed";

function notify() {
  window.dispatchEvent(new Event(CITIZEN_AUTH_EVENT));
}

function normalizeCitizen(raw: Partial<Citizen> | undefined): Citizen | undefined {
  if (!raw?.id || !raw.username) return undefined;
  const status = raw.status === "approved" || raw.status === "rejected"
    ? raw.status
    : "pending";
  const staffRole =
    raw.staffRole === "developer" || raw.staffRole === "admin"
      ? raw.staffRole
      : undefined;
  return {
    id: raw.id,
    username: raw.username,
    displayName: raw.displayName || raw.username,
    status,
    staffRole,
    isStaff: Boolean(raw.isStaff || staffRole),
  };
}

export async function fetchCitizenSession(): Promise<CitizenSession> {
  try {
    const res = await fetch("/api/citizen/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) return { authenticated: false };
    const data = (await res.json()) as CitizenSession;
    return {
      authenticated: Boolean(data.authenticated),
      citizen: normalizeCitizen(data.citizen),
    };
  } catch {
    return { authenticated: false };
  }
}

export async function registerCitizen(input: {
  username: string;
  password: string;
  displayName: string;
  note?: string;
}): Promise<{ ok: true; citizen: Citizen } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/citizen/register", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      citizen?: Citizen;
    };
    const citizen = normalizeCitizen(data.citizen);
    if (!res.ok || !citizen) {
      return { ok: false, error: data.error || "Could not submit application." };
    }
    notify();
    return { ok: true, citizen };
  } catch {
    return { ok: false, error: "Could not reach the registry." };
  }
}

export async function loginCitizen(
  username: string,
  password: string,
): Promise<{ ok: true; citizen: Citizen } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/citizen/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      citizen?: Citizen;
    };
    const citizen = normalizeCitizen(data.citizen);
    if (!res.ok || !citizen) {
      return { ok: false, error: data.error || "Wrong username or password." };
    }
    notify();
    return { ok: true, citizen };
  } catch {
    return { ok: false, error: "Could not reach the registry." };
  }
}

export async function logoutCitizen(): Promise<void> {
  try {
    await fetch("/api/citizen/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    /* ignore */
  }
  notify();
}
