# Home Server

Personal website and tools, served from a single-board computer on the home network.

| Path            | Feature                                                                |
| --------------- | ---------------------------------------------------------------------- |
| `/files`        | Private downloads (Microsoft login + allow list)                       |
| `/magic`        | Build/edit Tabletop Simulator decks for Magic: The Gathering           |
| `/upload`       | Public file drop                                                       |
| `/hijames`      | Leave a message for James                                              |
| `/files/<name>` | Public download links                                                  |
| `/santa`        | Secret santa (separate `secret-santa` repo; its build is served as-is) |
| `/<slug>`       | Personal redirects from `redirects.json`                               |

## Layout

npm workspaces, all TypeScript, Node 26 (see `.nvmrc`).

```
shared/   API contract types + Scryfall helpers used by both sides
server/   Express 5 API and static hosting (runs .ts directly via Node type stripping)
  src/config.ts       env parsing (fails fast on missing settings)
  src/app.ts          wires routes to services; everything is injected for tests
  src/routes/         thin HTTP layer
  src/services/       file storage, messages, card lookup, Gemini, santa
  src/middleware/     auth (Microsoft JWT), rate limits, error handling
  scripts/            card cache builder (cron)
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

The server sends `X-Robots-Tag: noindex, nofollow` on all responses, and the web app includes
the equivalent robots meta tag. `robots.txt` allows crawling so search engines can see these
directives. They are requests to crawlers, not access controls; public content remains accessible
and crawlers may ignore them.

## Commands

| Command               | What it does                                                               |
| --------------------- | -------------------------------------------------------------------------- |
| `npm run dev`         | API on :8080 with reload + Vite on :3000 (proxies `/api`, `/files/<name>`) |
| `npm test`            | Unit tests for every workspace (Vitest)                                    |
| `npm run typecheck`   | `tsc` for every workspace                                                  |
| `npm run lint`        | ESLint                                                                     |
| `npm run build`       | Builds the web app into `web/dist`                                         |
| `npm start`           | Runs the server (serves `web/dist`)                                        |
| `npm run build-cache` | Rebuilds `card-cache.json` from Scryfall bulk data                         |
| `scripts/deploy.sh`   | Pull, install, test and build on the server                                |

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
card-cache.json     built by `npm run build-cache`
redirects.json      [{ "path": "google", "url": "https://google.com" }]
```
