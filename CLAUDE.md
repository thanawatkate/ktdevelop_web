# ktdevelop web

Corporate portfolio + contact site with an admin panel. Next.js 15 (App Router) + React 19 + TypeScript, next-intl (th/en), MySQL via mysql2, Tailwind 3. Node 20 (`.nvmrc`).

## Commands

| Task | Command |
|---|---|
| Dev server | `npm run dev` (or `npm run dev:3007`) |
| Typecheck | `npx tsc --noEmit` |
| Unit tests | `npx vitest run` (or `npx vitest run test/<file>`) |
| E2E | `npx playwright test` (needs browsers + running app) |
| Build | `npm run build` |
| Share-host package | `npm run pack:sharehost` → `dist/ktdevelop-sharehost.zip` |
| Migrations | `npm run db:migrate` / `db:migrate:prod`; new file: `npm run db:migrate:create <name>` |

ESLint is not installed, so `npm run lint` does not work. Use `tsc` + vitest as the check.

Run vitest from PowerShell (path `D:\...`). From git-bash the lowercase `d:/` path loads vitest twice and every file fails with "Cannot read properties of undefined (reading 'config')". That is not a code failure.

## Layout

- `src/app` routes: `[locale]` public pages (th/en), `admin` (login + `(dashboard)`), `api/*`, `setup` (web installer)
- `src/core`: `entities`, `use-cases`, `security` (adminAuth, adminUserAuth, sanitize), `setup`
- `src/infrastructure`: `db`, `db.ts`, `repositories`
- `src/lib`: basePath, apiFetch, mail, rateLimit, sameOrigin, uploads, publicError
- `middleware.ts`: locale routing + admin guard
- `messages/th.json`, `messages/en.json`: all UI text
- `migrations/`: db-migrate files; `test/`: Vitest; `e2e/`: Playwright
- `deploy/sharehost/`: runtime files copied into the share-host zip (`app.js`, `next.config.js`, `i18n.js`, env template, Thai guide)

## Rules

- UI text goes through next-intl. Add every key to **both** th and en.
- Internal links, assets and client fetches use `withBasePath` / `assetUrl` (`src/lib/basePath.ts`) and `apiFetch`. Never hard-code a base path.
- API mutations: check same-origin + rate limit; admin endpoints check auth; SQL is parameterized only.
- Schema change = new migration with a working `down`. Never edit an existing migration.
- New env var → add it to `.env.example` and `deploy/sharehost/cpanel-env.txt`. Never commit `.env`.
- If you change runtime dependency versions, update the pins in `writeProductionPackageJson` in `scripts/pack-sharehost.js`. They must match the installed versions.
- Keep diffs minimal and follow neighbouring code style.

## Deploy (cPanel share-host)

The app runs at the domain root (`basePath` empty) as a cPanel "Setup Node.js App" (Passenger, startup `app.js`). App folder `/home/ktdevelo/webapp` is outside `public_html`. Build locally only (never on the host); the zip has no `node_modules`, so run NPM Install on the host. When updating, keep `.env`, `.setup-complete` and `public/uploads`. Full steps: `deploy/sharehost/DEPLOY-TH.md`.

## Agents

`.claude/agents/` defines the pipeline: system-analyst → implementer → test-writer → code-reviewer → test-runner → release-checker (GO/NO-GO).

## Token economy

Grep/Glob first, then read only the needed line ranges. Never read `node_modules`, `.next`, `dist`, `package-lock.json`, `test-results`.
