---
applyTo: 'server/**'
---

# Server (Express 5)

## Structure

- `src/index.ts`: the only place that reads config and creates real dependencies.
- `src/app.ts`: `createApp(deps: AppDependencies)`. Everything that does I/O is injected, so
  tests can pass fakes.
- `src/routes/*.ts`: thin routers (`xRouter(deps): Router`). Parse and validate input, call a
  service, shape the response.
- `src/services/*.ts`: logic and storage. Each one exports an interface plus a
  `createX(...)` factory that returns a plain object; don't use classes. Pure helpers are
  exported separately so they can be unit tested (e.g. `validateMessage`, `countCardNames`).
- `src/lib/*.ts`: small generic helpers (safe paths, upload names, env parsing, HTTP errors).
- `src/middleware/*.ts`: auth, the error handler, rate limiting.
- `scripts/`: cron jobs (`sync-cards.ts`). They may use `resolveDataPaths()` and
  `loadMagicBucketConfig()` but not `loadConfig()`, which requires the full web-server
  environment.
- `src/services/objectStore.ts`: `ObjectStore`, a Cloudflare R2 bucket through its S3 API
  (signed with `aws4fetch`). Each feature gets its own bucket and token.

## Errors

- Throw `badRequest`, `unauthorized`, `forbidden`, `notFound` or `new HttpError(status, msg)`
  from `src/lib/httpError.ts`. Their messages are shown to users.
- Express 5 forwards rejected promises, so async handlers don't need try/catch just to call
  `next(err)`.
- `middleware/errorHandler.ts` maps `HttpError`, Multer errors and body-parser errors to JSON
  `{ error }`. Anything else is logged and returned as a generic 500.

## Security rules (internet-facing, mostly unauthenticated)

- Every file name that comes from a request goes through `isSafeFileName` / `resolveInside`
  (`src/lib/safePath.ts`). Only plain names are allowed: no separators, no leading dot.
- File stores use `lstat` and never list or serve symlinks.
- Uploaded files get server-generated names (`buildUploadFileName`). Never use the client's
  name as a path.
- Public endpoints that write to disk or cost money get `hourlyRateLimit(...)`, with limits
  from `settings.rateLimitsPerHour`.
- Protected routes use the injected `authenticate` middleware (a Microsoft JWT plus an email
  allow list). It returns 401 when the token is missing or expired, which the web app handles
  by refreshing, and 403 when the user isn't allow-listed. Keep that distinction.
- Validate every request body field by type and length. `express.json()` keeps its default
  100 KB limit.
- Helmet's CSP is disabled because the santa build uses an inline script.

## Tests

- `src/test-utils.ts` provides `makeTempDir()`, which is cleaned up after each test.
- Mock `fetch`, Scryfall through the injectable `scryfall` client option, Gemini through the
  `generateContent` parameter, and R2 with an in-memory `ObjectStore` (or a fake `fetch` for
  `createR2ObjectStore`). Tests must never hit the network.
- Auth tests sign real JWTs with `jose` and a local JWKS (see `middleware/auth.test.ts`).
