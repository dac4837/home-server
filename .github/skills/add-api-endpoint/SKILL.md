---
name: add-api-endpoint
description: Add or extend a server API endpoint in home-server end to end (shared contract type, service, route, wiring, tests, web client call). Use when adding features such as file upload/delete, disk space, or a deck-list parser.
---

# Add an API endpoint

Follow the existing layering. `secure-files` (`routes/files.ts` + `services/fileStore.ts`) and
`messages` (`routes/messages.ts` + `services/messageStore.ts`) are good models.

1. **Contract:** if the web app consumes the response, add its type to `shared/src/api.ts`.
   Put any limit the UI also needs to know in `shared/src/limits.ts`.
2. **Service:** in `server/src/services/<name>.ts`, export an interface and a
   `create<Name>(...)` factory that returns a plain object. Take paths and clients as
   parameters; don't import config or create network clients inside. Export pure helpers
   (validation, parsing) separately.
   - Extending an existing service, such as adding `save`/`delete` to `FileStore`? Add the
     method to the interface and every implementation.
3. **Settings:** tunable constants go in `settings` (`server/src/config.ts`); per-machine
   values go in `.env`, read in `loadConfig()` and documented in `server/.env.example`.
4. **Route:** in `server/src/routes/<name>.ts`, export a `<name>Router(deps)` that returns
   `Router`.
   - Validate input and throw `badRequest`/`notFound`/etc. from `lib/httpError.ts`.
   - Use `isSafeFileName`/`resolveInside` for any file name from the request.
   - For uploads, use Multer with limits from `settings` (memory storage if the file isn't
     kept, disk storage plus `buildUploadFileName` if it is).
   - Public endpoints that write to disk or cost money get `hourlyRateLimit(limit)` (add the
     limit to `settings.rateLimitsPerHour`). Protected endpoints use the injected
     `authenticate` middleware.
5. **Wire it:** add the dependency to `AppDependencies` and mount the router under `/api/...`
   in `server/src/app.ts`, _before_ the static router. Create the real implementation in
   `server/src/index.ts`. Add a fake to the `setup()` defaults in `server/src/app.test.ts`.
6. **Server tests:** colocated `*.test.ts`. Unit-test the service with `makeTempDir()` and
   injected fakes (no network). Add a few supertest cases to `app.test.ts` covering success,
   validation failure and auth or rate limiting where relevant.
7. **Web:** add a call in `web/src/features/<feature>/<feature>Api.ts` using `requestJson` /
   `postJson` (public) or `authorizedRequest` (login required). Show errors with
   `describeError`.
8. **Verify:** `nvm use`, then
   `npm run typecheck && npm run lint && npm test && npm run build`.
