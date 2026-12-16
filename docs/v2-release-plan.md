# ELY.pos v2 release checklist

Updated 2026-12-16. Local candidate only. The remote main and v2 branches both pointed to
7c0897d before this hardening pass. Git history does not identify the version installed in the store.
Keep production locked. All agent work stays local. The owner controls any future rollout.

## Local checks

- Run npm run lint, npm test, npm run test:rules and npm run build. The rules suite uses
  demo-ely-rules and synthetic records. Check CI again on the exact release commit.
- For local interactive tests, start npm run delivery:emulators. In a separate PowerShell terminal
  set $env:VITE_DELIVERY_LOCAL = "true" before npm run dev. Use a clean browser profile and
  synthetic data. Start npm run delivery:sender for the local managed delivery flow.
  That sender is emulator-only. Keep production push disabled.
- Confirm the legacy owner can receive verification mail and has a verified sign-in before any
  rules change. Test an unverified account, the verification link, a refreshed token, sign-out
  and re-entry. The gate must never display an empty substitute store.
- Switch between two accounts and demo mode. Check history, cart drafts and customer notes.
  Finish all old drafts before upgrading. The former shared draft has no owner identifier,
  so v2 leaves it untouched and does not load it into any account.

## Register behavior to rehearse

- A sale, queue counter, daily stats and linked pre-order commit together. Undo reverses them
  together. Reopen is a separate deliberate action. Use the matching candidate rules for
  competing checkouts, stale undo protection and duplicate deletion checks.
- A disconnect or ten seconds without acknowledgement puts the original write in Pending sync.
  Keep the tab open and do not ring the sale twice. On a rejection, check the order ID in history
  and reconcile the payment first. Restore cart is available for a failed sale in the same session
  when the cart is empty. A failed undo can leave the original sale in history. Check before reselling.
- Reloading the same tab retains a review reference when session storage is available. It cannot
  recover the in-memory cart for a rejected write. Reviewed dismisses the notice without changing
  the database. Confirm the result and totals before dismissing it.
- Today includes all dated sales since the register opened that day, including earlier sales from
  other registers. Recent Orders is a bounded view across dates. Use the date picker for older days.
  The Z-reading covers the entire selected day regardless of search or fulfillment filters.
  Recent Orders offers today's Z-reading. Export Filtered Journal uses the visible filters.
  Weekly and monthly results are sales summaries. Treat an unverified preview as incomplete
  until the register is synced, pending sales are reconciled and the report is reopened.
- Select All Pending excludes completed orders. Expand Delivered to undo a status. Remaining
  is the value of undelivered stops on that trip. It does not confirm payments received.
- Check the portrait cart drawer and the receipt footer on the store iPad. Done should leave
  the sale intact. Only an explicit Undo should restore the cart.
- On the store iPad, pinch-zoom the register and a receipt, then tap cart remove, quantity and
  receipt share buttons with a fingertip. With a hardware keyboard, Tab should stay inside an
  open dialog, Enter on a focused button should press only that button, and focus should
  return to the card or row that opened the dialog.

## Local WebKit regression check

With Playwright and its WebKit browser installed, set DELIVERY_PLAYWRIGHT_PATH to the local
Playwright package directory if it is outside the checkout. In a separate PowerShell terminal
set $env:VITE_DELIVERY_LOCAL = "true" and run
`npm run dev -- --host 127.0.0.1 --port 5279 --strictPort`. Run
`node ui-tests/register-webkit.mjs` from the project root. The test uses a fresh demo context,
blocks external HTTP requests and checks checkout, reports and delivery with synthetic records.

## Device and data checks still required

Use an isolated test environment with separate Auth, database, hosting and web configuration.
The checked-in hosting target is live. Never reuse it for tests. Use synthetic or owner-sanitized data.

- Compare a known day against the previous version, including order count, revenue, customer
  counter, item totals and Z-reading. Check the legacy catalog and settings.
- On the store iPad, weigh a fractional quantity, add counted items, check centavos, issue and
  share a receipt, then undo within 15 seconds. Repeat with a pre-order and verify the buying list.
- Disconnect, check out, reload, reconnect and verify exactly one order and one stats increment.
  Repeat with undo. Confirm all writes have synced before changing versions.
- Double-tap checkout, start a new cart and try the previous Undo. Test two iPads checking out
  one pre-order. Confirm only one sale survives and check the rejected sale notice when offline.
- Rehearse a day with more than 50 orders. Compare history, dashboard and closing totals.
- Test the installed PWA upgrade and a second device. Start a trip, mark and undo delivery,
  end the trip, reopen the link and check that customer details and alerts stay hidden.
  A fresh rider page needs connectivity. An already open offline device cannot receive revocation
  until reconnect or local expiry. Treat active links as private.
- Record the candidate commit, devices, results and any discrepancies. Stop for access failures,
  mismatched totals, duplicate orders, pending writes or a failed rollback rehearsal.

## Future owner cutover and rollback

1. Confirm owner access, finish trips and carts, and drain pending writes outside operating hours.
   Save a database export and identify the actual previous hosting release and matching rules.
2. Compare the installed rules with the candidate. If the stop_ids contract is missing, coordinate
   rules first and web build immediately afterward. Old clients cannot save rider progress under
   the new rules and incompatible old rules may reject new trips. Avoid a hosting-only cutover.
3. Reload installed PWAs, issue new rider links and verify sign-in, totals and delivery updates.
   Monitor the first shift. Keep the previous release available.
4. On failure pause transactions and reconcile queued writes. Restore a tested compatible pair of
   hosting and rules, reviewing security implications before reverting protections. Refresh clients.
   Preserve sales since cutover. A database restore is a separate last-resort recovery decision.
