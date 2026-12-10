# Security review: rider links, delivery sessions, push alerts, repo data

Scope: `firestore.rules`, `src/services/deliverySessionService.js`, `src/services/deliveryNotifications.js`,
`src/services/deliveryNotificationEvent.js`, `local/delivery-notifications.mjs`, `public/delivery-push.js`,
and the repository contents. The review itself was read-only (reviewed on branch `v2` at `97b8803`; not a penetration
test). **Update 2026-12-10:** at the owner's explicit request, findings 2 and part of 3 were fixed in
`firestore.rules` and the delivery service, with emulator rules tests. **Nothing has been deployed**; see
"Deploying the rules fix" at the end.

## Model in one paragraph

A store owner creates a `delivery_sessions/{autoId}` document (24 h expiry, client-chosen) holding the day's stops
(customer name, address, notes, COD total, items). The rider opens `/#delivery/{autoId}` without signing in. The link
is a bearer secret: anyone holding the ID can read the session and, in production, write to it.

## Findings

### 1. High: the public repo's history contained customer names and addresses (history rewritten 2026-12-09)
- `main` tracked `orders_rows.csv` (347 orders; columns include `customer_name`, `address`), `products_rows.csv` and
  `supabase_backup.json` (341 `address` fields) in a **public** GitHub repo, including in old commits after `v2`
  deleted them from the tree.
- **Done:** all three paths were removed from every commit with `git filter-repo --invert-paths`, and `main`, `v2` and
  `v2-modernization` were force-pushed. A fresh mirror clone of GitHub afterwards shows no commit touching those paths
  and no match for any of the 172 customer names or 19 addresses in the data. The repo stayed public (it had 0 forks,
  0 stars, 0 pull requests, no branch protection). The three filenames are now in `.gitignore`.
- **GitHub-side purge: done by recreating the repository (2026-12-09).** GitHub kept serving the old unreferenced
  commits by SHA after the rewrite, so the repository was deleted and re-created under the same name and URL
  (public, same description and homepage) with only the clean `main`, `v2` and `v2-modernization` history. The old
  commit SHAs and raw-file URLs now return 404, and a fresh mirror clone of the new repo has no commit touching the
  three paths.
- **Still open:**
  1. Anyone who cloned before the rewrite still has the data; treat it as disclosed. Other machines of yours must
     re-clone (or reset to `origin/*`), never merge or push old branches, or the old history comes back.
  2. Decide whether affected customers should be told (Philippine Data Privacy Act considerations).
  3. A pre-rewrite backup bundle (contains the data) is still in the Claude scratchpad folder; delete it once you are
     happy. The untracked `_archive/` folder on the laptop also holds copies; it is gitignored and was never pushed.

### 2. High (production path): a rider link allows rewriting every stop (FIXED in code 2026-12-10, not yet deployed)
- Rules allow an unauthenticated update when the session is active and unexpired, if only `stops` and `updated_at`
  change and `stops.size()` is unchanged. **Nothing constrains what changes inside the stops.** Anyone with the link
  can call Firestore directly (the web config is public) and change `total`, `address`, `customer_name`, `items`, or
  mark stops Delivered. The app UI only toggles `status`, but the rules do not enforce that.
- The hardened path exists but is local-only: with `VITE_DELIVERY_LOCAL=true` all rider and POS mutations go through
  `local/delivery-notifications.mjs` (validated inputs, only `status` is touched for riders, owner checked via ID
  token, idempotent action IDs), and the rules then refuse client updates to those sessions
  (`managed_notifications`). That server is hard-wired to the `demo-ely-delivery` emulator project, so production
  has no equivalent.
- Fix options: (a) move rider status updates behind a server function (Cloud Function or similar) and drop the
  rider branch from the update rule; or (b) shrink the blast radius by storing rider-writable status in a separate
  per-stop document that rules can validate (`status in ['Pending','Delivered']`, only that field).
- Until then the practical mitigations are the 24 h expiry and ending sessions early (finding 5).
- **Fix (option b), in code, not deployed:** riders can no longer update the session document at all. Progress is
  written to `delivery_sessions/{id}/stop_status/{orderId}`; rules accept only `status` (`Pending`/`Delivered`),
  `delivered_at` and a server `updated_at`, only while the trip is active and unexpired, and only for order ids in the
  session's immutable `stop_ids` list (required on create). Amounts, names, addresses and items are now owner-only.
  The POS writes status through the same record, and the session listeners merge records over the stops
  (`src/services/deliveryStopStatus.js`), waiting for the first records before emitting so a stale status can never be
  copied back into an order. Sessions created before the rules change have no `stop_ids`, so riders on them cannot
  mark deliveries until the owner issues a new link.

### 3. Medium: session and notification feeds are readable by anyone with the ID
- `get` on a session is open to anyone while it is active and unexpired. It exposes names, addresses, delivery notes,
  totals and line items. IDs are 20-character random Firestore IDs, so guessing is not realistic; link forwarding
  (Messenger/Viber previews, browser history, screenshots) is.
- `delivery_sessions/{id}/notifications` allows `read` (including list) to anyone for the whole `expires_at` window,
  **even after the session is completed**, because it checks only `expires_at`, not `status`. Event bodies contain
  customer names ("Delivered to Maria Santos"). **Left as is on purpose:** the rider page learns "the store closed this
  trip" from this feed after the session turns completed, so gating on `status == 'active'` would break that notice.
  Only the emulator-only local server writes these events (production has no writer, so the feed is empty there), and
  clients cannot write to it.
- ~~Nothing caps `expires_at`~~ **Fixed in code:** create now requires `expires_at <= request.time + 48 h`, and
  owners can no longer change `expires_at` or `stop_ids` on update.

### 4. Medium: the "legacy store user" check is an email match (NOT changed: decision needed)
- `isLegacyStoreUser()` grants full read/write on `products`, `orders`, `app_settings`, `daily_stats` to the
  token whose `email` equals a hard-coded personal address, without checking `email_verified`. Add
  `&& request.auth.token.email_verified == true`. **Deliberately not applied yet:** the app also offers email and
  password sign-up, and if the store owner signs in that way with an unverified address, this change would lock them
  out of the live store. Confirm how the owner signs in (Google sign-in is always verified) before adding it.
- The personal address is also published in the public repo's rules file; consider moving the legacy store under a
  `users/{uid}` path or a custom claim.

### 5. Low / hygiene
- **No data retention:** expired sessions and notification events stay in Firestore forever. Configure a Firestore TTL
  policy on `expires_at` for `delivery_sessions` (and the outbox) in the console.
- **Revocation works:** `endDeliverySession` sets `status: completed`, which closes the rider read/write rules.
  Make "End trip" a prominent, one-tap action and remind staff to use it.
- **No rate limiting:** a link holder can toggle statuses repeatedly, generating events and (if enabled) pushes
  within the 24 h window. Low impact, but worth a server-side limiter if finding 2 is fixed with a server.
- **Any signed-in user can create sessions** (`owner_uid == auth.uid`). With open sign-up that allows storage abuse
  up to 1 MiB per document. Acceptable now; revisit if sign-up stays open.
- **Lock-screen content:** push bodies include customer first/last names. This is deliberate and short-lived; mention
  it to riders.
- **Rules tests (added 2026-12-10):** `npm run test:rules` runs 26 tests against the Firestore emulator under the
  `demo-ely-rules` project (never production): rider read/write limits, owner paths, `stop_status` validation,
  expiry cap, notifications. Six more tests run the real service code (create trip, rider listener, rider marks
  delivered, POS listener sees it with no stale status, POS undo reaches the rider, ended trip locks the rider out)
  against the real rules. It is not part of CI (needs the emulator and Java). On the owner's Windows machine the
  emulator can be left running after a run; if the next run says "port 8185 taken", stop the leftover `java.exe`
  that has `--project_id demo-ely-rules` in its command line.

## What looks solid
- `local/delivery-notifications.mjs`: strict ID and action-ID patterns, 16 KB body cap, 4000-char field cap, push
  endpoint host allow-list over HTTPS, ID-token verification for owner actions, transactional idempotency, refusal to
  run against a non-emulator host.
- `public/delivery-push.js` validates the notification hash with a regex before navigating.
- `.env` and the Admin SDK key are gitignored.
- Rider write attempts after the trip is closed are rejected in both rules and server.

## Deploying the rules fix (owner action; nothing here was deployed)
1. Create a separate staging Firebase project, deploy the new rules and the v2 build there, and run a full delivery
   trip: create a trip, open the rider link on a phone, mark and unmark a stop, end the trip.
2. Deploy to production outside delivery hours. Open trips created before the deploy lose rider updates until a new
   link is issued (trips last 24 h).
3. Order matters: deploy the rules first, then the web build, back to back. A new build on the old rules cannot create
   trips (the old rules reject `stop_ids`); an old build (including one cached by the PWA service worker) on the new
   rules cannot save rider progress, so riders should refresh the link after the deploy.
4. Rollback is redeploying the previous `firestore.rules`.
