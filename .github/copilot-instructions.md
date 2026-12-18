# Home Server: instructions for coding agents

Personal website and tools for one family, served from a single-board computer on a home
network. One server, no staging; downtime is acceptable. See `README.md` for features, setup and
the data directory layout. This file covers conventions and pitfalls.

## Layout

npm workspaces, TypeScript everywhere:

- `shared/`: API contract types (`api.ts`), shared limits, Scryfall helpers and preferred card
  printings. Imported as `@home/shared`, straight from source (no build). Must stay
  runtime-agnostic: no `node:` or DOM imports.
- `server/`: Express 5. `src/index.ts` wires real dependencies into `createApp()` (`src/app.ts`).
  More in `.github/instructions/server.instructions.md`.
- `web/`: React 19 + Vite + React Router 8 + Bootstrap. More in
  `.github/instructions/web.instructions.md`.
- Magic: The Gathering / Tabletop Simulator domain rules:
  `.github/instructions/magic.instructions.md`.

## Toolchain pitfalls

- **Node 26 is required** (`.nvmrc`). A new shell may default to an older Node, and then the
  server fails with `Unknown file extension ".ts"`. Run `nvm use` (after
  `source ~/.nvm/nvm.sh` if needed) before any `node`/`npm`/`npx` command.
- **The server runs `.ts` files directly through Node's type stripping; there is no compile
  step.** This means:
  - Relative imports must include the `.ts` extension (`import { x } from './foo.ts'`).
  - Only erasable TypeScript syntax is allowed: no `enum`, `namespace`, constructor parameter
    properties, or `import x = require()`. `tsconfig` enforces this (`erasableSyntaxOnly`).
  - Use `import type` / `type` modifiers for type-only imports (`verbatimModuleSyntax`).
- Prefer built-ins over new dependencies: `fetch` (not axios), `node --env-file` (not dotenv),
  `crypto.randomUUID()`. Ask before adding a package.

## Verify every change

```sh
npm run typecheck && npm run lint && npm test && npm run build
```

Format with `npm run format`. Prettier style: no semicolons, single quotes, 100-column lines,
no trailing commas.

## Conventions

- **Unit tests only**, with Vitest, in a colocated `*.test.ts(x)` next to the code. No
  integration or end-to-end tests. Server route tests use supertest with in-memory fakes (see
  `server/src/app.test.ts`).
- **Settings:** values that are the same on every machine go in the `settings` object in
  `server/src/config.ts`, and modules import them directly. Per-machine values and secrets come
  from `.env` through `loadConfig()` and are passed in from `index.ts`; document any new
  variable in `server/.env.example`. Facts about outside systems (Microsoft or Scryfall URLs,
  TTS format constants) stay next to the code that uses them.
- **Shared contracts:** request/response shapes used by both sides live in `shared/src/api.ts`.
  Limits both sides enforce (e.g. `MAX_DECK_PHOTOS`) live in `shared/src/limits.ts`.
- **Runtime data** lives under `DATA_DIR` (default `./data`, git-ignored). Never commit it, and
  never read or write it from tests; use temp dirs.
- `.local-dev/` is the owner's scratch folder (git-ignored). Don't rely on it.

## Deployment privacy

- Never put the deployed server's actual URL, hostname, IP address, or other identifying deployment
  details in any tracked file, including tests, fixtures, configuration, documentation, instructions,
  or generated examples, even when supplied in a prompt. Use loopback addresses for local tests and
  reserved example domains or clear placeholders in documentation. Actual deployment values belong
  only in ignored local environment files or deployment secrets.

## Scale and code review

Usage is a handful of users, almost never more than one person at a time.
When reviewing or writing code, weigh findings by that:

- **Don't flag** races between simultaneous requests (e.g. two submissions in the same
  millisecond, overlapping writes to the same file) or ask for locks, queues, retries, or
  collision-proof ids and atomic-write schemes to cover them, unless the fix is a trivial
  one-liner. A rare failure that the user can retry is acceptable.
- **Do flag** security problems (path traversal, symlinks, auth bypass, leaking private data,
  unbounded cost on public endpoints), data loss on a normal single-user path, and anything
  that breaks the old URLs listed below.
- Skip performance, caching and scalability suggestions; there is one small server and no
  traffic to optimize for. Keep the code simple over making it robust against load.

## Don't break

- The secret-santa client (a separate repo, deployed into `data/santa-client/`) calls
  `GET /elf/:elfId`, `GET /elfList/:elfId` and `PUT /elfList/:elfId`. Keep those paths and
  response shapes.
  - `:elfId` is the elf's `token` from `elves.json` if it has one, otherwise its `id`.
  - A wish-list item's `link` holds a URL **or** a plain product name, so the server can't
    guarantee it is a safe href. The client only links http(s) values, and the server rejects
    `javascript:`/`data:`/`vbscript:` values as a second layer. Don't loosen that.
- Old URLs people use: `/files`, `/magic`, `/upload`, `/hi<name>`, `/files/<name>`, `/santa/<id>`,
  `/health`, and the redirect slugs in `redirects.json`.
- Card image URLs baked into exported deck files: `/magic/<Scryfall id>` and
  `/magic/<id>/back` (anything after `?` is ignored).
- Cloud storage is split by feature: each gets its own R2 bucket and API token (card images use
  `R2_MAGIC_*`), so one feature's credentials can't reach another's files.

## Roadmap (design with these in mind; don't build unless asked)

- Files: folders, upload, delete, disk-space display, maybe SFTP. Extend the `FileStore`
  interface in `server/src/services/fileStore.ts`. Secure files will move to their own R2 bucket
  (with their own `R2_FILES_*` token) using `ObjectStore` from `services/objectStore.ts`.
- Messages: more recipients (`/hi<name>`) and audio recordings.
- Upload: require login and show free space.
- Removed on purpose: tappedout deck scraping, and the old nested-directory support in
  `/files`.
