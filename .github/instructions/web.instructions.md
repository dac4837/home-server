---
applyTo: 'web/**'
---

# Web (React 19 + Vite)

## Structure

- `src/router.tsx`: every route. Pages that need login are wrapped in `<RequireAuth>`.
- `src/features/<feature>/`: one folder per page, holding `XPage.tsx`, `xApi.ts` for its HTTP
  calls, and pure logic in its own files with tests.
- `src/api/http.ts`: `request`, `requestJson`, `postJson`, `ApiError`, `describeError`. Use
  these instead of calling `fetch` directly for our API. They throw `ApiError` (with a message
  safe to show users) on non-2xx responses.
- `src/api/authorized.ts`: `authorizedRequest` adds the MSAL bearer token and retries once
  with a refreshed token on 401.
- `src/auth/msal.ts`: the MSAL instance, which `main.tsx` initializes before rendering.
- `auth-bridge.html` + `src/auth/redirectBridge.ts`: the standalone MSAL v5 redirect bridge. The
  Microsoft redirect URI is `/auth_callback`; Express serves this page there (without COOP
  headers, `no-store`) and the Vite dev server rewrites to it. It is not a React route.
- `src/components/`: small shared UI (`Alert`, `Spinner`, `RequireAuth`).

## Conventions

- Import from `react-router`, not `react-router-dom`.
- Define components at module level, never inside another component (inner components lose
  their state on every render).
- Use a discriminated union for request status, e.g.
  `{ kind: 'idle' | 'sending' | 'sent' } | { kind: 'error'; message }`, rather than several
  booleans. See `UploadPage` and `MessagePage`.
- Don't call `setState` synchronously inside `useEffect`; the `react-hooks` lint rule fails on
  it. To reset a component's state, give it a `key` (see how `DeckEditor` keys `CardForm` and
  `ArtOptions`).
- Style with Bootstrap classes; put custom CSS in `src/styles.css`. Keep inline `style` to
  one-off values.
- Environment variables use the `VITE_` prefix and must be declared in `src/vite-env.d.ts` and
  `web/.env.example`.
- The page title (`__SITE_NAME__` in `index.html`) and `/manifest.json` are generated from
  `VITE_SITE_NAME` by the `site-metadata` plugin in `vite.config.ts`, so the site's name stays
  out of tracked files. Don't add a `public/manifest.json`.

## Dev server and tests

- `npm run dev` (at the repo root) runs the API on :8080 and Vite on :3000. Vite proxies
  `/api`, `^/files/.+` (public downloads) and `^/magic/.+` (card images). `/files` and `/magic`
  themselves are React pages, so don't proxy them.
- Tests run under jsdom with Testing Library (`src/test/setup.ts`). Prefer role- and
  label-based queries. Stub `fetch` with `vi.stubGlobal` and call `vi.unstubAllGlobals()`
  afterwards.
