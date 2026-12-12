/**
 * Bridge admin staff ↔ citizenship.
 * Supertallgamer is Developer; every other configured admin is Admin.
 */
import {
  loadAdminCredentials,
  matchAdminLogin,
} from "./adminSession.mjs";
import {
  citizenCookieHeader,
  createSessionForCitizenId,
  ensureApprovedStaffCitizen,
} from "./citizenStore.mjs";

export const DEVELOPER_USERNAME = "supertallgamer";

export function staffRoleForUsername(username) {
  const u = String(username || "")
    .trim()
    .toLowerCase();
  if (!u) return null;
  if (u === DEVELOPER_USERNAME) return "developer";
  return null;
}

export async function isConfiguredAdminUsername(username) {
  const u = String(username || "")
    .trim()
    .toLowerCase();
  if (!u) return false;
  const credentials = await loadAdminCredentials();
  return Boolean(
    credentials?.users?.some((user) => user.username.toLowerCase() === u),
  );
}

/** developer | admin | null */
export async function resolveStaffRole(username) {
  const u = String(username || "")
    .trim()
    .toLowerCase();
  if (!u) return null;
  if (u === DEVELOPER_USERNAME) return "developer";
  if (await isConfiguredAdminUsername(u)) return "admin";
  return null;
}

export async function openStaffCitizenSession(username, requestLike) {
  const citizen = await ensureApprovedStaffCitizen(username);
  const role = (await resolveStaffRole(username)) || "admin";
  const { token, citizen: sessionCitizen } = await createSessionForCitizenId(
    citizen.id,
  );
  return {
    citizen: { ...sessionCitizen, staffRole: role, isStaff: true },
    cookie: citizenCookieHeader(token, requestLike),
    token,
  };
}

/** Citizen login with admin door-code credentials. */
export async function tryAdminCitizenLogin(username, password, requestLike) {
  const credentials = await loadAdminCredentials();
  if (!credentials) return null;
  const matched = matchAdminLogin(credentials, username, password);
  if (!matched.ok) return null;
  return openStaffCitizenSession(matched.username, requestLike);
}
