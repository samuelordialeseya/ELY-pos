# v2 release plan

Status: **plan only.** Nothing here has been run. Production is locked (CLAUDE.md / AGENTS.md): no
`firebase deploy`, no CLI against project `freshbyely` / site `elypos`. The owner performs the final steps.

## Where things stand (checked with git)
- `origin/v2` is **29 commits ahead of `origin/main` and 0 behind** (counts unchanged by the history rewrite). `origin/main` is an ancestor of `v2`, so
  merging is a plain fast-forward and a trial merge shows no conflicts.
- The **local** `main` branch is stale and unrelated to `origin/main`: 51 commits each side since a much older
  common ancestor (looks like an earlier rewritten history). Do not merge or push local `main`. After confirming
  nothing unique is on it, realign it with `git fetch && git branch -f main origin/main` (or delete it).
- Customer-data files were scrubbed from all history on 2026-12-09 and `main`, `v2`, `v2-modernization` were
  force-pushed (see `docs/delivery-security-review.md` finding 1). Commit hashes in this doc written before that
  date no longer exist on GitHub. The GitHub-side purge (a Support request) has not been made yet.
- v2 adds three things that need real-world testing: the landing page, pre-orders, and live rider delivery.

## Gates before v2 reaches `main`
1. **Repo data exposure resolved**: history scrubbed (done); GitHub Support purge of old SHAs still to be requested (owner).
2. **Security review items 2-4 triaged.** Item 2 (rider link can rewrite stops) is the one that decides whether the
   live rider link ships on, off, or behind a server.
3. **CI green** on `v2` (`.github/workflows/ci.yml`: lint, `npm test`, build).
4. **Staging**: a separate Firebase project (for example `elypos-staging`) with its own Auth, Firestore and Hosting
   site, seeded with `src/data/demoSeed.js` data. Deploy v2 there; never to `freshbyely`.
5. **Store-day rehearsal on the real iPad** (PWA installed, sunlit counter):
   - ring up weighed and counted items; check totals against a calculator
   - checkout, undo within 5 s, Z-reading
   - receipt PNG shared to Viber/Messenger
   - pre-order -> buying list -> checkout
   - rider link on a phone: mark delivered, end trip, link stops working
   - airplane-mode checkout, then reconnect and confirm the order syncs once
6. **Data migration check**: v2 reads existing `products` / `orders` / `daily_stats`. Verify on a copy (export from
   production by the owner into staging) that v2 shows the same revenue totals as v1 for a known day.

## Cutover (owner)
1. Take a Firestore export of production (console) and keep it.
2. `git switch main && git merge --ff-only v2` (or open a PR `v2 -> main`; CI must pass), then push `main`.
3. Owner builds (`npm run build`) and deploys hosting during a quiet period (not market hours). Hosting only; leave
   `firestore.rules` for a separate, reviewed deploy.
4. Tell staff the PWA updates on next reload (service worker has `no-cache` headers on `sw.js`).
5. Watch the first morning rush; keep v1 reachable.

## Rollback
- Hosting: redeploy the previous release from Firebase Hosting's release history (one click in the console).
- Code: tag the last v1 commit (`git tag v1-last-good origin/main` before merging) so it is always findable.
- Data: v2 should not change document shapes in a breaking way; if the rehearsal shows it does, stop and fix before
  cutover. Restore from the export only as a last resort.

## Follow-ups after release
- Firestore TTL on `delivery_sessions.expires_at`.
- Rules unit tests with the emulator in CI.
- Tests beyond `moneyUtils`: cart merge/undo, `statsService` increments, pre-order totals.
- Customer credit (utang) and partial payments, a design conversation with the owner first.
