# Home Server

Personal website and tools, served from a single-board computer on the home network.

| Path            | Feature                                                                |
| --------------- | ---------------------------------------------------------------------- |
| `/files`        | Private downloads (Microsoft login + allow list)                       |
| `/magic`        | Build/edit Tabletop Simulator decks for Magic: The Gathering           |
| `/magic/<id>`   | Card images for those decks (redirects to Cloudflare R2)               |
| `/upload`       | Public file drop                                                       |
| `/hijames`      | Leave a message for James                                              |
| `/files/<name>` | Public download links                                                  |
| `/santa`        | Secret santa (separate `secret-santa` repo; its build is served as-is) |
| `/<slug>`       | Personal redirects from `redirects.json`                               |

## Layout

npm workspaces, all TypeScript, Node 26 (see `.nvmrc`).

```
shared/   API contract types, Scryfall helpers and preferred card printings used by both sides
server/   Express 5 API and static hosting (runs .ts directly via Node type stripping)
  src/config.ts       env parsing (fails fast on missing settings)
  src/app.ts          wires routes to services; everything is injected for tests
  src/routes/         thin HTTP layer
  src/services/       file storage, messages, card lookup + images (R2), Gemini, santa
  src/middleware/     auth (Microsoft JWT), rate limits, error handling
  scripts/            card index + card image sync (cron)
web/      React 19 + Vite + React Router + Bootstrap
  src/features/<feature>/   one folder per page
  src/features/magic/deck/  deck model + Tabletop Simulator conversion (pure, unit tested)
```

## Setup

```sh
nvm install && nvm use
npm install
cp server/.env.example server/.env   # fill in
cp web/.env.example web/.env         # fill in
```

The Azure app registration needs `<site origin>/auth_callback` (e.g. `http://localhost:3000/auth_callback`
for dev) as a single-page-application redirect URI. That path serves the standalone MSAL bridge page
`web/auth-bridge.html`, not a React route.

### Card images (Cloudflare R2)

Scryfall blocks Tabletop Simulator, so deck files load card images from this server instead:
`/magic/<Scryfall id>?name=shock` (and `/magic/<id>/back` for double-faced cards). The server
redirects to a link into a private R2 bucket that expires after 24 hours, copying the image from
Scryfall first if the bucket doesn't have it yet. `npm run sync-cards` uploads most images ahead
of time (one printing per card name plus tokens, about 4-5 GB, inside R2's free 10 GB), and
replaces low-resolution scans (kept under `lowres/`) once Scryfall has a better one.

1. Cloudflare dashboard -> R2: create a bucket (e.g. `home-magic`). Leave public access off (no
   r2.dev subdomain or custom domain: the signed links only work on R2's own endpoint).
2. R2 -> Manage API tokens: create an account token with **Object Read & Write** on that bucket
   only. Put the account id, bucket name, access key id and secret in `server/.env` (`R2_*`).
3. Set `VITE_PUBLIC_URL` in `web/.env` to the site's public address, which exported decks use.
4. Run `npm run sync-cards` once (the first run uploads for an hour or more), then from cron.

The secure-files feature should get its own bucket and token, so neither can read the other.

The server sends `X-Robots-Tag: noindex, nofollow` on all responses, and the web app includes
the equivalent robots meta tag. `robots.txt` allows crawling so search engines can see these
directives. They are requests to crawlers, not access controls; public content remains accessible
and crawlers may ignore them.

## Commands

| Command              | What it does                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `npm run dev`        | API on :8080 with reload + Vite on :3000 (proxies `/api`, `/files/<name>`, `/magic/<id>`) |
| `npm test`           | Unit tests for every workspace (Vitest)                                                   |
| `npm run typecheck`  | `tsc` for every workspace                                                                 |
| `npm run lint`       | ESLint                                                                                    |
| `npm run build`      | Builds the web app into `web/dist`                                                        |
| `npm start`          | Runs the server (serves `web/dist`)                                                       |
| `npm run sync-cards` | Rebuilds `card-index.json` from Scryfall bulk data and uploads new card images to R2      |
| `scripts/deploy.sh`  | Pull, install, test and build on the server                                               |

## Data directory

Runtime data lives in `DATA_DIR` (default `./data`, git-ignored). The names match the old
home-server layout, so `DATA_DIR` can point at the old checkout during migration.

```
securefiles/        files listed on /files (top-level files only)
files/              public download links (/files/<name>)
uploads/            files from /upload
james-messages/     messages from /hijames
elves/              secret santa data
santa-client/       secret santa build output
card-index.json     built by `npm run sync-cards`
redirects.json      [{ "path": "google", "url": "https://google.com" }]
```
