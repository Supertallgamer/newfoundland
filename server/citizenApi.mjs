import {
  COOKIE as ADMIN_COOKIE,
  createSessionToken,
  loadAdminCredentials,
  parseCookies,
  sessionCookieHeader,
  verifySessionToken,
} from "./adminSession.mjs";
import {
  castBallot,
  citizenCookieHeader,
  citizenFromToken,
  clearCitizenCookieHeader,
  createVote,
  deleteVote,
  getVote,
  listChatMessages,
  listVotes,
  loginCitizen,
  logoutCitizen,
  parseCitizenCookie,
  postChatMessage,
  purgeSeedVotes,
  registerCitizen,
  setVoteStatus,
  touchCitizenSession,
} from "./citizenStore.mjs";
import {
  openStaffCitizenSession,
  resolveStaffRole,
  tryAdminCitizenLogin,
} from "./staffCitizen.mjs";

function requireApproved(citizen) {
  if (citizen?.status === "approved") return null;
  return json(403, {
    error: "Your citizenship application is still awaiting admin approval.",
  });
}

async function withStaffFields(citizen) {
  if (!citizen) return null;
  const staffRole = await resolveStaffRole(citizen.username);
  if (!staffRole) return { ...citizen, isStaff: false };
  return { ...citizen, staffRole, isStaff: true };
}

async function decorateMessages(messages) {
  return Promise.all(
    messages.map(async (msg) => {
      const staffRole = await resolveStaffRole(
        msg.accountUsername || msg.username,
      );
      return {
        id: msg.id,
        username: msg.username,
        body: msg.body,
        createdAt: msg.createdAt,
        staffRole: staffRole || undefined,
      };
    }),
  );
}

function readAdminSession(request) {
  return loadAdminCredentials().then((credentials) => {
    if (!credentials?.password) return null;
    const cookies = parseCookies(request.headers.get("cookie") || "");
    return verifySessionToken(cookies[ADMIN_COOKIE], credentials.password);
  });
}

function json(status, data, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (k === "Set-Cookie") {
      const values = Array.isArray(v) ? v : [v];
      for (const cookie of values) {
        if (cookie) headers.append("Set-Cookie", String(cookie));
      }
      continue;
    }
    headers.set(k, String(v));
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function pathOf(request) {
  try {
    return new URL(request.url).pathname;
  } catch {
    return "";
  }
}

function refuseCrossSiteWrite(request) {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const site = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  if (site === "same-origin" || site === "none") return null;
  return json(403, { error: "Cross-site request blocked." });
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function requireCitizen(request) {
  const resolved = await resolveCitizen(request);
  if (!resolved.citizen) {
    return { error: json(401, { error: "Sign in required." }) };
  }
  return resolved;
}

/** Citizen cookie, or admin bridge → approved staff citizen. */
async function resolveCitizen(request) {
  const token = parseCitizenCookie(request.headers.get("cookie") || "");
  let citizen = token ? await citizenFromToken(token) : null;
  if (citizen) {
    return {
      citizen: await withStaffFields(citizen),
      token,
      setCitizenCookie: null,
    };
  }
  const adminSession = await readAdminSession(request);
  if (adminSession?.username) {
    const staff = await openStaffCitizenSession(
      adminSession.username,
      request,
    );
    return {
      citizen: staff.citizen,
      token: staff.token,
      setCitizenCookie: staff.cookie,
    };
  }
  return { citizen: null, token: "", setCitizenCookie: null };
}

async function requireAdmin(request) {
  const credentials = await loadAdminCredentials();
  if (!credentials?.password) {
    return { error: json(503, { error: "Admin is not configured." }) };
  }
  const cookies = parseCookies(request.headers.get("cookie") || "");
  const session = verifySessionToken(cookies[ADMIN_COOKIE], credentials.password);
  if (!session) {
    return { error: json(401, { error: "Admin sign-in required." }) };
  }
  return { session };
}

export async function handleCitizenWeb(request) {
  const path = pathOf(request);
  // Use /api/citizen/ (or exact /api/citizen) so /api/citizenship/* is not claimed.
  if (
    !(path === "/api/citizen" || path.startsWith("/api/citizen/")) &&
    !path.startsWith("/api/chat") &&
    !(path === "/api/votes" || path.startsWith("/api/votes/"))
  ) {
    return null;
  }

  const crossSite = refuseCrossSiteWrite(request);
  if (crossSite) return crossSite;

  try {
    if (path === "/api/citizen/session" && request.method === "GET") {
      const token = parseCitizenCookie(request.headers.get("cookie") || "");
      let citizen = token ? await touchCitizenSession(token) : null;
      const adminSession = await readAdminSession(request);

      // Admin cookie alone is enough for full citizenship access.
      if (adminSession?.username) {
        const staff = await openStaffCitizenSession(
          adminSession.username,
          request,
        );
        const sameAccount =
          citizen &&
          citizen.username.toLowerCase() === staff.citizen.username.toLowerCase();
        if (!sameAccount) {
          return json(
            200,
            { authenticated: true, citizen: staff.citizen },
            { "Set-Cookie": staff.cookie },
          );
        }
        return json(
          200,
          {
            authenticated: true,
            citizen: await withStaffFields(citizen),
          },
          { "Set-Cookie": citizenCookieHeader(token, request) },
        );
      }

      if (!citizen) return json(200, { authenticated: false });
      return json(
        200,
        {
          authenticated: true,
          citizen: await withStaffFields(citizen),
        },
        { "Set-Cookie": citizenCookieHeader(token, request) },
      );
    }

    if (path === "/api/citizen/register" && request.method === "POST") {
      const body = await readBody(request);
      try {
        const citizen = await registerCitizen(body);
        const logged = await loginCitizen({
          username: citizen.username,
          password: body.password,
        });
        return json(
          200,
          { ok: true, citizen: logged.citizen },
          { "Set-Cookie": citizenCookieHeader(logged.token, request) },
        );
      } catch (err) {
        return json(400, {
          error: err instanceof Error ? err.message : "Registration failed",
        });
      }
    }

    if (path === "/api/citizen/login" && request.method === "POST") {
      const body = await readBody(request);
      try {
        const logged = await loginCitizen(body);
        const citizen = await withStaffFields(logged.citizen);
        const cookies = [citizenCookieHeader(logged.token, request)];
        // Staff who use the citizen form also receive an admin session.
        if (citizen?.isStaff) {
          const credentials = await loadAdminCredentials();
          if (credentials?.password) {
            const adminToken = createSessionToken(
              citizen.username,
              credentials.password,
            );
            if (adminToken) {
              cookies.push(sessionCookieHeader(adminToken, request));
            }
          }
        }
        return json(
          200,
          { ok: true, citizen },
          { "Set-Cookie": cookies },
        );
      } catch {
        const staffLogin = await tryAdminCitizenLogin(
          body.username,
          body.password,
          request,
        );
        if (!staffLogin) {
          return json(401, { error: "Wrong username or password." });
        }
        const credentials = await loadAdminCredentials();
        const cookies = [staffLogin.cookie];
        if (credentials?.password) {
          const adminToken = createSessionToken(
            staffLogin.citizen.username,
            credentials.password,
          );
          if (adminToken) {
            cookies.push(sessionCookieHeader(adminToken, request));
          }
        }
        return json(
          200,
          { ok: true, citizen: staffLogin.citizen },
          { "Set-Cookie": cookies },
        );
      }
    }

    if (path === "/api/citizen/logout" && request.method === "POST") {
      const token = parseCitizenCookie(request.headers.get("cookie") || "");
      await logoutCitizen(token);
      return json(
        200,
        { ok: true },
        { "Set-Cookie": clearCitizenCookieHeader(request) },
      );
    }

    if (path === "/api/chat" && request.method === "GET") {
      const auth = await requireCitizen(request);
      if (auth.error) return auth.error;
      const blocked = requireApproved(auth.citizen);
      if (blocked) return blocked;
      const messages = await decorateMessages(await listChatMessages());
      const headers = auth.setCitizenCookie
        ? { "Set-Cookie": auth.setCitizenCookie }
        : {};
      return json(200, { messages }, headers);
    }

    if (path === "/api/chat" && request.method === "POST") {
      const auth = await requireCitizen(request);
      if (auth.error) return auth.error;
      const blocked = requireApproved(auth.citizen);
      if (blocked) return blocked;
      const body = await readBody(request);
      try {
        await postChatMessage(auth.citizen, body.body);
        const messages = await decorateMessages(await listChatMessages());
        const headers = auth.setCitizenCookie
          ? { "Set-Cookie": auth.setCitizenCookie }
          : {};
        return json(200, { ok: true, messages }, headers);
      } catch (err) {
        return json(400, {
          error: err instanceof Error ? err.message : "Could not post",
        });
      }
    }

    if (path === "/api/votes" && request.method === "GET") {
      await purgeSeedVotes();
      const votes = await listVotes();
      return json(200, { votes });
    }

    if (path === "/api/votes" && request.method === "POST") {
      const auth = await requireAdmin(request);
      if (auth.error) return auth.error;
      const body = await readBody(request);
      try {
        const vote = await createVote({
          title: body.title,
          summary: body.summary,
          options: body.options,
          createdBy: auth.session.username || "Admin",
          closesAt: body.closesAt || null,
        });
        return json(200, { ok: true, vote });
      } catch (err) {
        return json(400, {
          error: err instanceof Error ? err.message : "Could not create vote",
        });
      }
    }

    const voteMatch = path.match(/^\/api\/votes\/([^/]+)$/);
    if (voteMatch && request.method === "GET") {
      const resolved = await resolveCitizen(request);
      const vote = await getVote(
        decodeURIComponent(voteMatch[1]),
        resolved.citizen?.id || null,
      );
      if (!vote) return json(404, { error: "Vote not found" });
      const headers = resolved.setCitizenCookie
        ? { "Set-Cookie": resolved.setCitizenCookie }
        : {};
      return json(200, { vote }, headers);
    }

    if (voteMatch && request.method === "POST") {
      const auth = await requireCitizen(request);
      if (auth.error) return auth.error;
      const blocked = requireApproved(auth.citizen);
      if (blocked) return blocked;
      const body = await readBody(request);
      try {
        const vote = await castBallot(
          decodeURIComponent(voteMatch[1]),
          auth.citizen.id,
          String(body.optionId || ""),
        );
        const headers = auth.setCitizenCookie
          ? { "Set-Cookie": auth.setCitizenCookie }
          : {};
        return json(200, { ok: true, vote }, headers);
      } catch (err) {
        return json(400, {
          error: err instanceof Error ? err.message : "Could not cast ballot",
        });
      }
    }

    const voteStatusMatch = path.match(/^\/api\/votes\/([^/]+)\/status$/);
    if (voteStatusMatch && request.method === "POST") {
      const auth = await requireAdmin(request);
      if (auth.error) return auth.error;
      const body = await readBody(request);
      try {
        const vote = await setVoteStatus(
          decodeURIComponent(voteStatusMatch[1]),
          body.status,
        );
        return json(200, { ok: true, vote });
      } catch (err) {
        return json(400, {
          error: err instanceof Error ? err.message : "Could not update vote",
        });
      }
    }

    if (voteMatch && request.method === "DELETE") {
      const auth = await requireAdmin(request);
      if (auth.error) return auth.error;
      try {
        const result = await deleteVote(decodeURIComponent(voteMatch[1]));
        return json(200, result);
      } catch (err) {
        return json(400, {
          error: err instanceof Error ? err.message : "Could not delete vote",
        });
      }
    }

    return json(404, { error: "Not found" });
  } catch (err) {
    console.error("[citizen-api]", err);
    return json(500, { error: "Citizen services failed" });
  }
}
