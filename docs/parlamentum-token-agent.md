# Parlamentum token refresh agent

Parlamentum session JWTs expire about weekly. This agent does **not** log in
with your Parlamentum password. It reads `localStorage.token` from a Chrome
window that is already signed in (CDP on port 9399 — same setup as the gameplay
agent), pushes that token into the Newfoundland site when needed, then calls
**Sync Parlamentum** once so parliament/news refresh live — a few seconds of
host CPU, not a polling loop.

## One-time setup

1. Chrome with remote debugging, logged into parlamentum.org as you:
   ```bash
   chrome --remote-debugging-port=9399
   ```
2. Site admin env (same as `/admin`): `ADMIN_USERNAME`, `ADMIN_DOOR_CODE`
   — use the values from your host secrets, never commit them.
3. Target site:
   ```bash
   set SITE_URL=https://YOUR-VERCEL-OR-GROK-URL
   ```

## Run once

```powershell
cd newfoundland-empire
$env:SITE_URL="https://YOUR-APP.vercel.app"
$env:ADMIN_USERNAME="your-admin-username"
$env:ADMIN_DOOR_CODE="your-admin-password"
$env:CDP_URL="http://127.0.0.1:9399"
node scripts/parlamentum-token-agent.mjs
```

Force a token push even if the site still thinks the token is valid:

```powershell
$env:FORCE="1"
node scripts/parlamentum-token-agent.mjs
```

Skip the live sync step (token only):

```powershell
$env:SKIP_SYNC="1"
node scripts/parlamentum-token-agent.mjs
```

Schedule every few hours on your PC (Task Scheduler) — the **site** only runs
one short sync per run.

## Optional: also update Vercel env

```powershell
$env:VERCEL_TOKEN="…"
$env:VERCEL_PROJECT_ID="…"
# $env:VERCEL_TEAM_ID="…"   # if the project is under a team
node scripts/parlamentum-token-agent.mjs
```

After a Vercel env change, trigger a redeploy so all instances see the new value.

## Schedule (Windows Task Scheduler / cron)

Run daily (or when sync fails). Example cron:

```
0 8 * * * cd /path/to/newfoundland-empire && SITE_URL=https://… ADMIN_USERNAME=… ADMIN_DOOR_CODE=… node scripts/parlamentum-token-agent.mjs
```

## What the site stores

`POST /api/admin/parlamentum-token` (admin session required) writes
`.parlamentum-token` (gitignored). Live API reads prefer a non-expired file
over a stale `PARLAMENTUM_TOKEN` env value.
