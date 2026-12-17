# ELY.pos (v2.0) Workspace Guidelines & Operational Rules

## 🚨 CRITICAL RULE: NO PRODUCTION DEPLOYS UNLESS THE USER EXPLICITLY SAYS SO

**Ely's Fresh Fruits & Veggies is actively using this application in live store operations.**

No agent, script, or automated tool may deploy or overwrite production resources on its own initiative.

1. **FIREBASE DEPLOYMENTS ONLY ON THE USER'S EXPLICIT INSTRUCTION:**
   - Do not run `firebase deploy` (any variant) or any CLI command targeting project `freshbyely` or site `elypos` unless the user explicitly tells you to deploy in the current conversation. One instruction covers one deploy only.
   - Every deploy bumps the patch version in `package.json` (2.0.1 → 2.0.2 …), shown in the sidebar pill.
   - When told to deploy: deploy only from `main` after the change is merged and CI is green; stop local Vite servers; run `npm ci`, `npm run lint`, `npm test`, `npm run build` (and `npm run test:rules` if `firestore.rules` changed); then run exactly `firebase deploy --only firestore:rules,hosting --project freshbyely`.
   - Afterwards, check https://elypos.web.app read-only: its asset names must match `dist/index.html`. If anything fails, stop and report it.
   - NEVER deploy Cloud Functions or change production data, users or project settings.

2. **LOCAL DEVELOPMENT & TESTING ONLY:**
   - All development and validation must run locally using:
     - `npm run dev` (local Vite development server)
     - `npm run build` (local production bundle verification)
     - `npm run preview` (local preview of the production build)
     - Firebase Local Emulator Suite if local database mocking is required.

3. **GIT & BRANCHING SAFETY:**
   - All v2.0 development, refactoring, and experimental updates must be committed to development/feature branches (e.g., `v2-modernization`).
   - Do not push breaking changes directly to `main`.
