# The British Empire in Parlamentum

Official site for the Newfoundland / British Empire presence in Parlamentum.

**Live:** https://newfoundland-parlamentum.vercel.app  
**Agreed price:** 700 NAM (paid when the site is done and easy to edit).

## Run locally

```bash
npm install
npm run dev
```

Open: http://127.0.0.1:3947  

Production: `npm run build && npm start` (Next.js serves the UI and `/api/*`).

## What’s in the site

- Imperial home (coat of arms, motto, proclamation teaser)
- Full proclamation at `/proclamation`
- Institution pages: Crown, Government, Peers & Orders, Parliament, Colonial Office, Courts, Lawbook, Empire
- National News from *The Newfoundland Evening Herald*
- Parliament members directory
- **Citizenship:** apply at `/register`, status at `/citizenship`, sign-in at `/login`
  - Admins approve or decline under **Admin → Citizenship applications**
  - Approved citizens use `/chat` and `/votes`
  - Sessions stay signed in after closing the browser (180-day cookie)
- **Staff:** admin login also opens citizenship; citizen login accepts admin door codes
  - Only staff see the **Admin** shortcut
  - Chat tags: blue **Admin**, purple **Developer** (SuperTallGamer)
- **Changelog:** `/changelog` — current release **v1.0.0**. New versions are cut when you say to update/publish the site
- Phone dock and iPad/tablet rail layouts
- Links: YouTube, Discord, wiki, Parlamentum country page (no X / Twitter)

## Admin

- Local: http://127.0.0.1:3947/admin  
- Credentials are never shipped in the repo. Set host secrets:
  - `ADMIN_USERNAME` + `ADMIN_DOOR_CODE` (or `ADMIN_PASSWORD`)
  - optional `ADMIN_USERS` JSON for extra accounts
  - or a gitignored `.admin-local.json` (see `.admin-local.json.example`)
- Also set `ADMIN_SESSION_SECRET` in production
- Edits apply live as you type (title, motto, proclamation, links, page copy)
- Publish votes and review citizenship applications from the admin console

## Database

- Published host: Postgres (declared by `migrations/*.sql`)
- Local/dev: PGlite (in-memory) when `DATABASE_URL` is unset

## National News / Parlamentum sync

Homepage **National News** shows the latest article from the Evening Herald.

```bash
# needs PARLAMENTUM_TOKEN or /tmp/parl-token.txt
npm run sync:news
```

When the JWT expires (~weekly), see `docs/parlamentum-token-agent.md`:

```bash
SITE_URL=https://newfoundland-parlamentum.vercel.app npm run agent:parlamentum-token
```

## Domains (Vercel)

Main site: **https://newfoundland-parlamentum.vercel.app**

`vercel.json` redirects `britain-parlamentum.vercel.app` → that main domain.  
Add `britain-parlamentum.vercel.app` on the same Vercel project so the redirect can fire.

## Still needed from Jonas

1. Lawbook / constitution text  
2. Exact royal family names / locked page copy  
