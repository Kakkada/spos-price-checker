# AGENTS.md

## What this is

Ionic 9 / Angular 22 standalone SPA (still the fresh starter template — one commit) for the Smart POS price checker. Capacitor 9 wraps it for iOS/Android. Single project, no monorepo.

Lives inside the `Smart PoS - Cloud/` multi-project folder — see `../AGENTS.md` for sibling projects (PHP API, websocket, other Ionic apps). Note that sibling docs describe Angular 18 + Karma; **this repo uses Angular 22 + Vitest**, so don't copy their patterns.

## Commands

| Command | Purpose |
|---|---|
| `npm start` | Dev server on `http://localhost:4200` |
| `npm run build` | Production build → `www/` (NOT `dist/`); also the only thing that typechecks `src/` |
| `npm run lint` | Full gate: `ng lint --max-warnings 0` → `tsc -p tsconfig.e2e.json` → `prettier --check` |
| `npm run lint:fix` | `eslint --fix` + `prettier --write` |
| `npm run test:unit` | Vitest once (`ng test --no-watch`) |
| `npm run test:e2e` | Playwright |
| `npm test` | unit + e2e |

Run `npm run lint && npm test` before finishing. There is no CI.

## Testing

- **Unit**: Vitest via `ng test` (not Karma). Single file: `npx ng test --no-watch --include src/app/home/home.page.spec.ts`; single suite: add `--filter "HomePage"`.
- **E2E**: `npx playwright test e2e/app.spec.ts`. Playwright auto-starts the dev server on port 4200 (`reuseExistingServer` locally) — don't start one manually first, or kill it if already running. Only the Mobile Chrome (Pixel 7) profile is configured.
- `src/test-setup.ts` polyfills `window.matchMedia` for jsdom — Ionic components need it; don't delete.
- `vitest.config.mts` sets `fsModuleCache: false` on purpose (stale-bundle issue with Angular's unit-test builder). Don't re-enable.
- The e2e test asserts starter text (`#container` / "Ready to create an app?") from `home.page.html` — update `e2e/app.spec.ts` when you change that page.

## Conventions (enforced by lint)

- Element selectors: `app` prefix, kebab-case; class suffixes `Page` / `Component` (`eslint.config.js`).
- Pages are standalone components with SCSS; generate with `npx ng generate page <name>` (Ionic toolkit defaults: standalone + scss).
- Prettier only covers `**/*.{ts,html}` — SCSS is neither checked nor formatted.
- Production build enforces a **2kb warn / 4kb error budget per component style** (`angular.json`); keep component SCSS minimal or move shared styles to `src/global.scss`.
- `src/environments/environment.ts` is swapped with `environment.prod.ts` on production builds (file replacement in `angular.json`).

## Gotchas

- `npm run lint` does **not** typecheck app code — only e2e files. Use `npm run build` to catch TS/template errors in `src/`.
- Capacitor `webDir` is `www` and `appId` is still the starter placeholder `io.ionic.starter` (`capacitor.config.ts`) — replace before shipping.
- Native `android/` / `ios/` projects are not present yet; they're gitignored and excluded from lint/prettier. Create them with `npx cap add android|ios` + `npx cap sync` if needed.
