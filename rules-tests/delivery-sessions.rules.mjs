// Firestore rules tests for live delivery sessions. Run with `npm run test:rules`, which starts
// the Firestore EMULATOR under a demo-* project id (never production) and runs this file.
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const HOUR = 3600_000;
let testEnv;

const stop = (orderId) => ({
  orderId,
  customer_name: "Ana",
  address: "1 Main St",
  delivery_notes: "",
  total: 100,
  status: "Pending",
  delivered_at: null,
  items: []
});

function sessionDoc(overrides = {}) {
  const expiresMs = overrides.expires_at_ms ?? Date.now() + HOUR;
  return {
    owner_uid: "owner1",
    store_name: "Ely",
    date: "2026-12-10",
    rider_name: "Rider",
    status: "active",
    created_at: Timestamp.now(),
    updated_at: Timestamp.now(),
    expires_at: Timestamp.fromMillis(expiresMs),
    expires_at_ms: expiresMs,
    stops: [stop("o1"), stop("o2")],
    stop_ids: ["o1", "o2"],
    ...overrides
  };
}

const delivered = () => ({
  status: "Delivered",
  delivered_at: new Date().toISOString(),
  updated_at: serverTimestamp()
});
const pending = () => ({ status: "Pending", delivered_at: null, updated_at: serverTimestamp() });

const rider = () => testEnv.unauthenticatedContext().firestore();
const owner = () => testEnv.authenticatedContext("owner1").firestore();
const stranger = () => testEnv.authenticatedContext("someone-else").firestore();
const statusRef = (db, sessionId, orderId) =>
  doc(db, "delivery_sessions", sessionId, "stop_status", orderId);

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-ely-rules",
    firestore: { rules: readFileSync("firestore.rules", "utf8") }
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "delivery_sessions", "open"), sessionDoc());
    await setDoc(doc(db, "delivery_sessions", "closed"), sessionDoc({ status: "completed" }));
    await setDoc(
      doc(db, "delivery_sessions", "expired"),
      sessionDoc({ expires_at_ms: Date.now() - HOUR })
    );
    // Created before stop_ids existed: riders must not be able to write progress for it.
    const legacy = sessionDoc();
    delete legacy.stop_ids;
    await setDoc(doc(db, "delivery_sessions", "legacy"), legacy);
    await setDoc(doc(db, "delivery_sessions", "open", "notifications", "n1"), {
      type: "delivered",
      body: "Delivered to Ana",
      createdAt: Date.now()
    });
    await setDoc(doc(db, "delivery_sessions", "expired", "notifications", "n1"), {
      type: "delivered",
      body: "Delivered to Ana",
      createdAt: Date.now()
    });
    await setDoc(statusRef(db, "closed", "o1"), {
      status: "Delivered",
      delivered_at: new Date().toISOString(),
      updated_at: Timestamp.now()
    });
  });
});

describe("session document: rider (link holder, not signed in)", () => {
  it("can read an active, unexpired session", async () => {
    await assertSucceeds(getDoc(doc(rider(), "delivery_sessions", "open")));
  });

  it("cannot read a completed or expired session", async () => {
    await assertFails(getDoc(doc(rider(), "delivery_sessions", "closed")));
    await assertFails(getDoc(doc(rider(), "delivery_sessions", "expired")));
  });

  it("cannot list sessions", async () => {
    await assertFails(getDocs(collection(rider(), "delivery_sessions")));
  });

  it("cannot rewrite stops, amounts or anything else on the session", async () => {
    const ref = doc(rider(), "delivery_sessions", "open");
    const tampered = [{ ...stop("o1"), total: 1, address: "evil" }, stop("o2")];
    await assertFails(updateDoc(ref, { stops: tampered, updated_at: serverTimestamp() }));
    await assertFails(updateDoc(ref, { status: "completed", updated_at: serverTimestamp() }));
    await assertFails(updateDoc(ref, { rider_name: "x" }));
    await assertFails(
      updateDoc(ref, { expires_at: Timestamp.fromMillis(Date.now() + 365 * 24 * HOUR) })
    );
  });

  it("cannot create or delete sessions", async () => {
    await assertFails(setDoc(doc(rider(), "delivery_sessions", "new"), sessionDoc()));
    await assertFails(deleteDoc(doc(rider(), "delivery_sessions", "open")));
  });
});

describe("session document: owner", () => {
  it("can create a session with stop_ids that match stops", async () => {
    await assertSucceeds(setDoc(doc(owner(), "delivery_sessions", "new"), sessionDoc()));
  });

  it("cannot create without stop_ids, with mismatched stop_ids or for someone else", async () => {
    const noIds = sessionDoc();
    delete noIds.stop_ids;
    await assertFails(setDoc(doc(owner(), "delivery_sessions", "a"), noIds));
    await assertFails(
      setDoc(doc(owner(), "delivery_sessions", "b"), sessionDoc({ stop_ids: ["o1"] }))
    );
    await assertFails(
      setDoc(doc(owner(), "delivery_sessions", "c"), sessionDoc({ owner_uid: "someone-else" }))
    );
  });

  it("cannot create a session that expires more than 48 hours out", async () => {
    await assertFails(
      setDoc(
        doc(owner(), "delivery_sessions", "long"),
        sessionDoc({ expires_at_ms: Date.now() + 72 * HOUR })
      )
    );
  });

  it("can edit stop details and end the trip", async () => {
    const ref = doc(owner(), "delivery_sessions", "open");
    await assertSucceeds(
      updateDoc(ref, {
        stops: [{ ...stop("o1"), address: "2 New St" }, stop("o2")],
        updated_at: serverTimestamp()
      })
    );
    await assertSucceeds(updateDoc(ref, { status: "completed", updated_at: serverTimestamp() }));
  });

  it("cannot extend expiry or change stop_ids after creation", async () => {
    const ref = doc(owner(), "delivery_sessions", "open");
    await assertFails(
      updateDoc(ref, { expires_at: Timestamp.fromMillis(Date.now() + 100 * HOUR) })
    );
    await assertFails(updateDoc(ref, { stop_ids: ["o1", "o2", "o3"] }));
  });

  it("another signed-in user cannot modify or delete it", async () => {
    const ref = doc(stranger(), "delivery_sessions", "open");
    await assertFails(updateDoc(ref, { rider_name: "x", updated_at: serverTimestamp() }));
    await assertFails(deleteDoc(ref));
  });

  it("can list only their own sessions", async () => {
    const mine = (db, uid) =>
      getDocs(query(collection(db, "delivery_sessions"), where("owner_uid", "==", uid)));
    await assertSucceeds(mine(owner(), "owner1"));
    await assertFails(mine(stranger(), "owner1"));
    await assertFails(getDocs(collection(owner(), "delivery_sessions")));
  });
});

describe("stop_status: rider progress records", () => {
  it("lets a rider mark a real stop delivered, then pending again", async () => {
    await assertSucceeds(setDoc(statusRef(rider(), "open", "o1"), delivered()));
    await assertSucceeds(setDoc(statusRef(rider(), "open", "o1"), pending()));
  });

  it("rejects orders that are not part of the trip", async () => {
    await assertFails(setDoc(statusRef(rider(), "open", "zzz"), delivered()));
  });

  it("rejects writes on completed, expired or pre-stop_ids sessions", async () => {
    await assertFails(setDoc(statusRef(rider(), "closed", "o2"), delivered()));
    await assertFails(setDoc(statusRef(rider(), "expired", "o1"), delivered()));
    await assertFails(setDoc(statusRef(rider(), "legacy", "o1"), delivered()));
  });

  it("rejects extra fields, bad status values and inconsistent timestamps", async () => {
    const ref = statusRef(rider(), "open", "o1");
    await assertFails(setDoc(ref, { ...delivered(), total: 1 }));
    await assertFails(setDoc(ref, { ...delivered(), status: "Paid" }));
    await assertFails(setDoc(ref, { ...pending(), delivered_at: new Date().toISOString() }));
    await assertFails(setDoc(ref, { ...delivered(), updated_at: Timestamp.fromMillis(0) }));
    await assertFails(setDoc(ref, { status: "Delivered", updated_at: serverTimestamp() }));
    await assertFails(setDoc(ref, { ...delivered(), delivered_at: "x".repeat(200) }));
  });

  it("never allows deleting a record", async () => {
    await assertSucceeds(setDoc(statusRef(rider(), "open", "o1"), delivered()));
    await assertFails(deleteDoc(statusRef(rider(), "open", "o1")));
    await assertFails(deleteDoc(statusRef(owner(), "open", "o1")));
  });

  it("lets a rider read progress only while the trip is open", async () => {
    await assertSucceeds(getDocs(collection(rider(), "delivery_sessions", "open", "stop_status")));
    await assertFails(getDocs(collection(rider(), "delivery_sessions", "closed", "stop_status")));
  });

  it("lets the owner read progress after the trip ended, and write while it is open", async () => {
    await assertSucceeds(getDoc(statusRef(owner(), "closed", "o1")));
    await assertFails(getDoc(statusRef(stranger(), "closed", "o1")));
    await assertSucceeds(setDoc(statusRef(owner(), "open", "o2"), delivered()));
    await assertFails(setDoc(statusRef(owner(), "closed", "o2"), delivered()));
  });
});

describe("notifications feed", () => {
  it("blocks both direct and feed reads after the trip ends", async () => {
    const feed = collection(rider(), "delivery_sessions", "closed", "notifications");
    await assertFails(getDocs(feed));
    await assertFails(getDoc(doc(feed, "n1")));
  });

  it("is readable during active trips and never writable from clients", async () => {
    await assertSucceeds(
      getDocs(collection(rider(), "delivery_sessions", "open", "notifications"))
    );
    await assertFails(
      getDocs(collection(rider(), "delivery_sessions", "expired", "notifications"))
    );
    await assertFails(
      setDoc(doc(owner(), "delivery_sessions", "open", "notifications", "n2"), {
        type: "delivered",
        body: "forged"
      })
    );
  });
});
