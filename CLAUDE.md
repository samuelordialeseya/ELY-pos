# ELY.pos (pos-ipad)

React 19 + Vite + Firebase POS for Ely's Fresh Fruits & Veggies. Used live in the store.

## Commands
- `npm run dev` — local dev server (port 5180)
- `npm run build` — production bundle check
- `npm run lint` — ESLint
- `npm test` — Vitest unit tests (currently `src/utils/moneyUtils.test.js`)
- `npm run test:rules` - Firestore rules tests against the local emulator (not production)
- `npm run preview` — preview the built bundle
- `npm run delivery:emulators` — Firebase emulators (auth + firestore) for local testing

There is no typecheck script. Before calling a task done, run `npm run lint`, `npm test` and `npm run build` and fix any errors. CI (`.github/workflows/ci.yml`) runs the same three. A second CI job runs `npm run test:rules` (Firestore rules tests on the emulator, `demo-ely-rules` project; needs Java and the Firebase CLI). Run it locally after any `firestore.rules` change.

## Never do
- Never run `firebase deploy` (any variant) or any CLI command targeting project `freshbyely` or site `elypos`, unless the user explicitly tells you to deploy in the current conversation. Never deploy on your own initiative, and one "deploy" covers only that one deploy, not later ones. `npm run deploy` intentionally fails; see "Deploying to production" below.
- Never push breaking changes to `main`; work on feature/dev branches.
- Never read, print, edit or commit `.env` or `freshbyely-firebase-adminsdk-*.json` (gitignored secrets).
- Don't edit `firestore.rules`, `dist/`, or `_archive/` unless explicitly asked.

## Deploying to production (only when the user explicitly says to)
1. In the PR, bump the patch version in `package.json` and `package-lock.json` (2.0.1 → 2.0.2 …; stay on 2.x unless the user says otherwise). The sidebar pill shows it, so the store can tell the new version is running.
2. Deploy only from `main`, after the change is merged through a PR and CI is green.
3. Stop any local Vite dev servers (they lock `esbuild.exe`), then run `npm ci`, `npm run lint`, `npm test` and `npm run build`. Run `npm run test:rules` too if `firestore.rules` changed.
4. Run exactly: `firebase deploy --only firestore:rules,hosting --project freshbyely`. No other Firebase command against production (no functions, no data changes, no project or user settings).
5. Afterwards, check the live site read-only: the asset names in https://elypos.web.app must match `dist/index.html`. Report the result.
6. If anything fails, stop and report it. Don't retry with different flags or try to fix production by hand.

## Conventions
- Use the Firebase emulator, not production, for anything that needs a database.
- Design and product context live in `DESIGN.md` and `PRODUCT.md`; check them before UI changes.
- Operational rules also live in `AGENTS.md`.
