import { describe, expect, it } from "vitest";
import { deliveryAmounts, diffStopStatuses, mergeStopStatuses } from "./deliveryStopStatus";

const session = {
  id: "s1",
  stops: [
    { orderId: "a", status: "Pending", delivered_at: null, total: 100, address: "1 Main" },
    { orderId: "b", status: "Delivered", delivered_at: "2026-01-01T00:00:00.000Z", total: 50 }
  ]
};

it("keeps the trip total fixed as stops are delivered and reopened", () => {
  expect(deliveryAmounts(session.stops)).toEqual({ total: 150, remaining: 100 });
  const done = mergeStopStatuses(session, { a: { status: "Delivered" } });
  expect(deliveryAmounts(done.stops)).toEqual({ total: 150, remaining: 0 });
  const reopened = mergeStopStatuses(done, { b: { status: "Pending" } });
  expect(deliveryAmounts(reopened.stops)).toEqual({ total: 150, remaining: 50 });
});

describe("mergeStopStatuses", () => {
  it("returns the same object when there are no records", () => {
    expect(mergeStopStatuses(session, {})).toBe(session);
    expect(mergeStopStatuses(session)).toBe(session);
  });

  it("overlays a Delivered record without touching other stop fields", () => {
    const merged = mergeStopStatuses(session, {
      a: { status: "Delivered", delivered_at: "2026-02-02T00:00:00.000Z" }
    });
    expect(merged.stops[0]).toMatchObject({
      status: "Delivered",
      delivered_at: "2026-02-02T00:00:00.000Z",
      total: 100,
      address: "1 Main"
    });
    expect(merged.stops[1]).toBe(session.stops[1]);
    expect(session.stops[0].status).toBe("Pending");
  });

  it("lets a Pending record undo a stop that was Delivered at creation", () => {
    const merged = mergeStopStatuses(session, { b: { status: "Pending", delivered_at: null } });
    expect(merged.stops[1]).toMatchObject({ status: "Pending", delivered_at: null });
  });

  it("ignores records for unknown orders and unrecognised status values", () => {
    expect(mergeStopStatuses(session, { zzz: { status: "Delivered" } })).toBe(session);
    const merged = mergeStopStatuses(session, { a: { status: "Hacked" } });
    expect(merged).toBe(session);
  });

  it("passes through null or stop-less sessions", () => {
    expect(mergeStopStatuses(null, {})).toBeNull();
    const bare = { id: "x" };
    expect(mergeStopStatuses(bare, { a: { status: "Delivered" } })).toBe(bare);
  });
});

describe("diffStopStatuses", () => {
  const trip = (statusA, statusB = "Pending") => ({
    id: "t1",
    stops: [
      { orderId: "a", status: statusA, customer_name: "Ana" },
      { orderId: "b", status: statusB, customer_name: "Ben" }
    ]
  });

  it("treats a trip seen for the first time as the baseline", () => {
    const { changes, seen } = diffStopStatuses(new Map(), [trip("Delivered")]);
    expect(changes).toEqual([]);
    expect(seen.get("t1").get("a")).toBe("Delivered");
  });

  it("reports stops that were delivered or set back to pending", () => {
    const first = diffStopStatuses(new Map(), [trip("Pending", "Delivered")]);
    const { changes } = diffStopStatuses(first.seen, [trip("Delivered", "Pending")]);
    expect(changes).toEqual([
      { sessionId: "t1", orderId: "a", status: "Delivered", customerName: "Ana" },
      { sessionId: "t1", orderId: "b", status: "Pending", customerName: "Ben" }
    ]);
  });

  it("reports nothing when statuses are unchanged", () => {
    const first = diffStopStatuses(new Map(), [trip("Pending")]);
    expect(diffStopStatuses(first.seen, [trip("Pending")]).changes).toEqual([]);
  });

  it("forgets trips that are no longer active", () => {
    const first = diffStopStatuses(new Map(), [trip("Pending")]);
    expect(diffStopStatuses(first.seen, []).seen.size).toBe(0);
  });
});
