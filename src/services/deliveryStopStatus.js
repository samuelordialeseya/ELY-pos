import { roundCentavos } from "../utils/moneyUtils";

/**
 * Riders (and the POS) record delivery progress in delivery_sessions/{id}/stop_status/{orderId}
 * instead of rewriting the session document, so a rider link can never change amounts, names,
 * addresses or items. This overlays those progress records onto the session's own stops.
 *
 * statusById: { [orderId]: { status, delivered_at } }. A missing record means "use the stop as
 * created". Returns the same session object when nothing changes.
 */
export function mergeStopStatuses(session, statusById = {}) {
  if (!session || !Array.isArray(session.stops)) return session;
  let changed = false;
  const stops = session.stops.map((stop) => {
    const record = statusById?.[stop?.orderId];
    if (!record) return stop;
    const status = record.status === "Delivered" ? "Delivered" : "Pending";
    const deliveredAt =
      status === "Delivered" ? record.delivered_at || stop.delivered_at || null : null;
    if (stop.status === status && (stop.delivered_at || null) === deliveredAt) return stop;
    changed = true;
    return { ...stop, status, delivered_at: deliveredAt };
  });
  return changed ? { ...session, stops } : session;
}

// Delivery status is the only progress signal. This is not a payment ledger.
export function deliveryAmounts(stops) {
  let total = 0;
  let remaining = 0;
  for (const stop of stops) {
    const amount = roundCentavos(Number(stop.total) || 0);
    total += amount;
    if (stop.status !== "Delivered") remaining += amount;
  }
  return { total: roundCentavos(total), remaining: roundCentavos(remaining) };
}

/**
 * Compares live trips with the stop statuses seen last time and lists the stops whose status
 * changed. Trips seen for the first time only set the baseline, so opening the app or starting
 * a new trip never counts as a rider update.
 *
 * seen: Map of sessionId -> Map(orderId -> status). Returns { seen, changes }.
 */
export function diffStopStatuses(seen, sessions = []) {
  const next = new Map();
  const changes = [];
  for (const session of sessions) {
    if (!session?.id || !Array.isArray(session.stops)) continue;
    const before = seen.get(session.id);
    const statuses = new Map();
    for (const stop of session.stops) {
      if (!stop?.orderId) continue;
      const status = stop.status === "Delivered" ? "Delivered" : "Pending";
      statuses.set(stop.orderId, status);
      const previous = before?.get(stop.orderId);
      if (previous && previous !== status) {
        changes.push({
          sessionId: session.id,
          orderId: stop.orderId,
          status,
          customerName: stop.customer_name || "Customer"
        });
      }
    }
    next.set(session.id, statuses);
  }
  return { seen: next, changes };
}
