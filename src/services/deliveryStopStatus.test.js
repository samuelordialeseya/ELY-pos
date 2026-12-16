import { describe, expect, it } from "vitest";
import { deliveryAmounts, mergeStopStatuses } from "./deliveryStopStatus";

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
