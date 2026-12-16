// End-to-end check of src/services/deliverySessionService.js against the Firestore EMULATOR with the
// real firestore.rules: owner (POS) and rider (unsigned link holder) each get their own Firestore
// context. Run with `npm run test:rules`.
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ db: null }));
vi.mock("../src/firebaseClient.js", () => ({
  get db() {
    return state.db;
  },
  localDeliveryEnabled: false
}));

const service = await import("../src/services/deliverySessionService.js");

let testEnv;
let ownerDb;
let riderDb;
const asOwner = () => {
  state.db = ownerDb;
};
const asRider = () => {
  state.db = riderDb;
};

const user = { uid: "owner1" };
const orders = [
  { id: "o1", customer_name: "Ana", address: "1 Main St", total: 100, status: "Pending", items: [] },
  { id: "o2", customer_name: "Ben", address: "2 Side St", total: 50, status: "Pending", items: [] }
];

/** Collects emissions from a listener and resolves when one satisfies `until`. */
function watch(subscribe) {
  const seen = [];
  let resolve;
  let pred = () => false;
  const unsub = subscribe((value) => {
    seen.push(value);
    if (resolve && pred(value)) resolve(value);
  });
  return {
    seen,
    unsub,
    until(predicate, ms = 8000) {
      const hit = seen.find(predicate);
      if (hit) return Promise.resolve(hit);
      pred = predicate;
      return new Promise((res, rej) => {
        resolve = res;
        setTimeout(() => rej(new Error("timed out waiting for emission")), ms);
      });
    }
  };
}

const statusOf = (session, id) => session?.stops.find((s) => s.orderId === id)?.status;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-ely-rules",
    firestore: { rules: readFileSync("firestore.rules", "utf8") }
  });
  await testEnv.clearFirestore();
  ownerDb = testEnv.authenticatedContext("owner1").firestore();
  riderDb = testEnv.unauthenticatedContext().firestore();
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("delivery service against real rules", () => {
  let id;

  it("owner creates a trip (stop_ids written, rules accept it)", async () => {
    asOwner();
    const created = await service.createDeliverySession({
      user,
      storeName: "Ely",
      date: "2026-12-10",
      riderName: "Rider",
      orders
    });
    id = created.id;
    // Stops are sorted by address phase, so compare as a set.
    expect([...created.stop_ids].sort()).toEqual(["o1", "o2"]);
  });

  it("rider sees the trip, marks a stop delivered, and nothing else changes", async () => {
    asRider();
    const rider = watch((cb) => service.listenToDeliverySession(id, cb));
    const first = await rider.until((s) => s?.stops?.length === 2);
    expect(statusOf(first, "o1")).toBe("Pending");

    await service.updateSessionStopStatus(id, "o1", "Delivered");
    const after = await rider.until((s) => statusOf(s, "o1") === "Delivered");
    expect(after.stops.find((s) => s.orderId === "o1")).toMatchObject({
      total: 100,
      address: "1 Main St",
      customer_name: "Ana"
    });
    expect(statusOf(after, "o2")).toBe("Pending");
    expect(after.stops.find((s) => s.orderId === "o1").delivered_at).toEqual(expect.any(String));
    rider.unsub();
  });

  it("POS listener never shows a stale status for the delivered stop", async () => {
    asOwner();
    const pos = watch((cb) => service.listenToActiveDeliverySessions({ user }, cb, () => {}));
    const withTrip = await pos.until((list) => list.some((s) => s.id === id));
    expect(statusOf(withTrip.find((s) => s.id === id), "o1")).toBe("Delivered");
    // Every emission that included the trip must already carry the rider's status.
    for (const list of pos.seen) {
      const s = list.find((x) => x.id === id);
      if (s) expect(statusOf(s, "o1")).toBe("Delivered");
    }
    pos.unsub();
  });

  it("POS undoing a delivery is mirrored to the rider via the same record", async () => {
    asRider();
    const rider = watch((cb) => service.listenToDeliverySession(id, cb));
    await rider.until((s) => statusOf(s, "o1") === "Delivered");
    asOwner();
    await service.syncOrderStatusToSessionDoc(id, "o1", "Pending");
    await rider.until((s) => statusOf(s, "o1") === "Pending");
    rider.unsub();
  });

  it("rider cannot mark an order that is not on the trip", async () => {
    asRider();
    await expect(service.updateSessionStopStatus(id, "not-on-trip", "Delivered")).rejects.toThrow(
      /ended or expired|can't take updates/
    );
  });

  it("after the owner ends the trip the rider is locked out with a clear message", async () => {
    asRider();
    const live = watch((cb) => service.listenToDeliverySession(id, cb, (err) => cb(err.code), { rider: true }));
    await live.until((s) => s?.stops?.length === 2);
    asOwner();
    await service.endDeliverySession(id);
    await live.until((s) => s === "permission-denied");
    live.unsub();
    asRider();
    const reopened = watch((cb) => service.listenToDeliverySession(id, cb, (err) => cb(err.code), { rider: true }));
    await reopened.until((s) => s === "permission-denied");
    reopened.unsub();
    expect(reopened.seen).toEqual(["permission-denied"]);
    await expect(service.updateSessionStopStatus(id, "o2", "Delivered")).rejects.toThrow(
      /ended or expired|can't take updates/
    );
  });
});
