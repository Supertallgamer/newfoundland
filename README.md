# The British Empire in Parlamentum

Hired site for the Newfoundland / British Empire presence in Parlamentum.
Develop and review locally first; GitHub/hosting comes when Jonas is happy.

**Agreed price:** 700 NAM (paid when the site is done and easy to edit).

## Run locally

```bash
cd newfoundland-empire
npm install
npm run dev
```

Open: http://127.0.0.1:3947  
Production: `npm run build && npm start` (Next.js serves the UI and `/api/*`).

## Admin

- http://127.0.0.1:3947/admin
- Credentials are **never** shipped in the site. Configure them via host secrets
  `ADMIN_USERNAME` + `ADMIN_DOOR_CODE` (primary login), optional `ADMIN_USERS`
  JSON for extra accounts (e.g. `[{"username":"editor","password":"…"}]`), or a
  local gitignored `.admin-local.json` (see `.admin-local.json.example`).
- Login is checked on the server; the session cookie is HttpOnly.
- Edits apply to the live site as you type — no refresh needed
- Edit title, motto, proclamation, YouTube, Discord, wiki, country link, coat of arms URL

## National News

The homepage **National News** block shows only the **latest** article from
**The Newfoundland Evening Herald** on Parlamentum.

```bash
# needs PARLAMENTUM_TOKEN or /tmp/parl-token.txt
npm run sync:news
```

While `npm run dev` runs, `/api/national-news` can also pull live if a token is present.

When the JWT expires (~weekly), run the token agent (Chrome must already be
signed into parlamentum.org with CDP on 9399) — see
`docs/parlamentum-token-agent.md`:

```bash
SITE_URL=https://YOUR-APP.vercel.app npm run agent:parlamentum-token
```

## Client notes already in the build

- **Foreign Office** (not Colonial Office)
- **Imperial Lawbook** page (`/lawbook`)
- **Territories** — “The Provinces under the Crown”
- YouTube: `https://www.youtube.com/@NewfoundlandBroadcastingComp`
- Discord: `https://discord.gg/sNjAyqJCFh`
- Parlamentum country page: `https://parlamentum.org/country/cmvtaocwz9jbr9nz5x0msznat`
- No X / Twitter
- Phone layout: hamburger nav, stacked cards, sticky footer

## Still needed from Jonas

1. Official Discord invite URL
2. Lawbook / constitution text
3. Any exact royal family names / page copy he wants locked in
