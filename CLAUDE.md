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
- Never run `firebase deploy` (any variant) or any CLI command targeting project `freshbyely` or site `elypos`. Production is locked; `npm run deploy` intentionally fails.
- Never push breaking changes to `main`; work on feature/dev branches.
- Never read, print, edit or commit `.env` or `freshbyely-firebase-adminsdk-*.json` (gitignored secrets).
- Don't edit `firestore.rules`, `dist/`, or `_archive/` unless explicitly asked.

## Conventions
- Use the Firebase emulator, not production, for anything that needs a database.
- Design and product context live in `DESIGN.md` and `PRODUCT.md`; check them before UI changes.
- Operational rules also live in `AGENTS.md`.
