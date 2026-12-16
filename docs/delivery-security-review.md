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
is a bearer secret: anyone holding the ID can read the session and submit delivery progress while active. The installed production rules have not been checked.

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
- The earlier rules allowed an unauthenticated update when the session is active and unexpired, if only `stops` and `updated_at`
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

### 3. Rider privacy (updated locally 2026-12-16)

Anyone holding an active link can see its customer information. Share only with the assigned rider.
The candidate restricts notification reads to active, unexpired trips, waits for a server-confirmed
manifest on open and hides details at expiry or loss of access. An offline rider who already opened
a valid link can retain details until reconnect or local expiry. This does not erase stored copies.

### 4. Legacy store identity (updated locally 2026-12-16)

The candidate requires the configured email and a verified token for root collections. The register
offers verification and sign-out before loading store data. Confirm owner access before rollout.
A future UID or custom claim migration could remove the hard-coded email.

### 5. Low / hygiene
- **No data retention:** expired sessions and notification events stay in Firestore forever. Configure a Firestore TTL
  policy on `expires_at` for `delivery_sessions` (and the outbox) in the console.
- **Revocation works:** `endDeliverySession` sets `status: completed`, which closes the rider read/write rules.
  Make "End trip" a prominent, one-tap action and remind staff to use it.
- **No rate limiting:** a link holder can toggle statuses repeatedly, generating events and (if enabled) pushes
  within the 24 h window. Low impact, but worth a server-side limiter if finding 2 is fixed with a server.
- **Any signed-in user can create sessions** (`owner_uid == auth.uid`). With open sign-up that allows storage abuse
  up to 1 MiB per document. Acceptable now; revisit if sign-up stays open.
- **Lock-screen content:** the local sender selects fixed text by event type, even for older event
  records. New in-app delivery messages use stop numbers. Push navigation still carries a private
  trip link. Keep device access restricted and push disabled outside the emulator.
- **Rules tests** run locally and in CI with the Firestore emulator. They cover rider access,
  legacy store verification, account isolation, pre-orders and checkout accounting.

## What looks solid
- `local/delivery-notifications.mjs`: strict ID and action-ID patterns, 16 KB body cap, 4000-char field cap, push
  endpoint host allow-list over HTTPS, ID-token verification for owner actions, transactional idempotency, refusal to
  run against a non-emulator host.
- `public/delivery-push.js` validates the notification hash with a regex before navigating.
- `.env` and the Admin SDK key are gitignored.
- Rider write attempts after the trip is closed are rejected in both rules and server.

## Release dependency

Follow the [v2 release checklist](v2-release-plan.md) for verification, compatible rules and
hosting versions, open trips and rollback. No production changes were made in this review.
