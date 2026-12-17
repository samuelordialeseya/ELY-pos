import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where
} from "firebase/firestore";
import { db, localDeliveryEnabled } from "../firebaseClient";
import { changeDeliverySession } from "./deliveryNotificationEvent";
import { mutateDelivery } from "./deliveryNotifications";
import { mergeStopStatuses } from "./deliveryStopStatus";

const COLLECTION_NAME = "delivery_sessions";
const STOP_STATUS_COLLECTION = "stop_status";
const DEMO_STORAGE_KEY = "elypos_demo_delivery_sessions";
const DEMO_CHANNEL_NAME = "elypos_demo_delivery";
const DEMO_LOCAL_EVENT = "elypos_demo_delivery_local";

const FLAG_LABELS = {
  fragile: "🥚 Fragile",
  cold: "🧊 Keep Cold",
  bulky: "📦 Bulky",
  care: "⚠️ Handle Care"
};

/**
 * Computes delivery Phase priority for sorting stops (Phase 4 -> 3 -> 2 -> 1 -> others).
 */
export function getAddressPriority(addr = "") {
  const val = String(addr || "").trim();
  if (val.startsWith("4")) return 1;
  if (val.startsWith("3")) return 2;
  if (val.startsWith("2")) return 3;
  if (val.startsWith("1")) return 4;
  return 5;
}

/**
 * Formats an address, automatically adding "Phase" prefix if it starts with Phase 1-4 digits.
 */
export function formatDeliveryAddress(addr = "") {
  const val = String(addr || "").trim();
  if (!val) return "No address provided";
  if (/^[1-4]/.test(val) && !/^phase\b/i.test(val)) {
    return `Phase ${val}`;
  }
  return val;
}

/**
 * Returns true if the sessionId belongs to Demo Sandbox mode.
 */
export function isDemoSessionId(sessionId = "") {
  return String(sessionId || "").startsWith("demo-");
}

function readDemoSessionsMap() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeDemoSessionsMap(map, updatedSessionId = null) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in demo mode
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(DEMO_LOCAL_EVENT, { detail: { sessionId: updatedSessionId } })
    );
  }
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
      ch.postMessage({ type: "sessions_updated", sessionId: updatedSessionId });
      ch.close();
    } catch {
      // BroadcastChannel unavailable
    }
  }
}

function subscribeDemoChannel(callback) {
  let ch = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      ch = new BroadcastChannel(DEMO_CHANNEL_NAME);
      ch.onmessage = () => callback();
    } catch {
      ch = null;
    }
  }
  const onStorage = (e) => {
    if (!e.key || e.key === DEMO_STORAGE_KEY) callback();
  };
  const onLocal = () => callback();

  window.addEventListener("storage", onStorage);
  window.addEventListener(DEMO_LOCAL_EVENT, onLocal);

  return () => {
    if (ch) {
      try {
        ch.close();
      } catch {
        // Ignore close errors
      }
    }
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(DEMO_LOCAL_EVENT, onLocal);
  };
}

export function listenToDemoDeliveryAlerts(sessionId, onData) {
  const emit = () => {
    const sessions = Object.values(readDemoSessionsMap());
    onData(sessions
      .filter((session) => session.expires_at_ms > Date.now() && (!sessionId || session.id === sessionId))
      .flatMap((session) => session.notifications || [])
      .filter((event) => event.audience === (sessionId ? "rider" : "pos"))
      .sort((a, b) => b.createdAt - a.createdAt).slice(0, 25));
  };
  emit();
  return subscribeDemoChannel(emit);
}

function mutateDemoSession(sessionId, action, payload) {
  const map = readDemoSessionsMap();
  const existing = map[sessionId];
  if (!existing) throw new Error("Demo delivery session not found.");
  if (action === "close" && existing.status === "completed") return;
  const change = changeDeliverySession(existing, action, payload);
  if (!change) return;
  map[sessionId] = {
    ...existing,
    ...change.patch,
    updated_at: new Date().toISOString(),
    notifications: [{
      ...change.event, id: doc(collection(db, COLLECTION_NAME)).id, sessionId,
      audience: action === "rider-status" ? "pos" : "rider"
    }, ...(existing.notifications || [])].slice(0, 50)
  };
  writeDemoSessionsMap(map, sessionId);
}

/**
 * Builds normalized stop objects from selected POS orders.
 */
function buildSessionStops(orders = [], noteOverrides = {}) {
  return [...orders]
    .sort((a, b) => getAddressPriority(a.address) - getAddressPriority(b.address))
    .map((o) => {
      const overrideNote = noteOverrides[o.id];
      const finalNotes =
        overrideNote !== undefined ? String(overrideNote).trim() : String(o.delivery_notes || "").trim();

      return {
        orderId: o.id,
        customer_name: o.customer_name || "Customer",
        address: o.address || "No address provided",
        delivery_notes: finalNotes,
        total: Number(o.total) || 0,
        status: o.status === "Delivered" ? "Delivered" : "Pending",
        delivered_at: o.status === "Delivered" ? new Date().toISOString() : null,
        items: (o.items || []).map((it) => ({
          name: it.name || "Item",
          quantity: Number(it.quantity) || 0,
          unit: it.unit || "pc",
          subtotal: Number(it.subtotal) || 0,
          special_flag: it.special_flag || "",
          flag_label: it.special_flag ? FLAG_LABELS[it.special_flag] || "" : ""
        }))
      };
    });
}

/**
 * Builds a shareable hash URL for a live delivery session.
 */
export function getRiderSessionUrl(sessionId) {
  if (typeof window === "undefined" || !sessionId) return `/#delivery/${sessionId}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#delivery/${sessionId}`;
}

/**
 * Creates a single-document live delivery session (1 Firestore write in cloud mode, or localStorage in demo mode).
 */
export async function createDeliverySession({
  user,
  isDemoMode = false,
  storeName = "My Store",
  date = "",
  riderName = "",
  orders = [],
  noteOverrides = {}
}) {
  const stops = buildSessionStops(orders, noteOverrides);
  const now = new Date();
  const expiresMs = now.getTime() + 24 * 60 * 60 * 1000;

  if (isDemoMode || !user) {
    const sessionId = `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const demoDoc = {
      id: sessionId,
      owner_uid: "demo",
      store_name: storeName,
      date,
      rider_name: riderName.trim(),
      status: "active",
      created_at: now.toISOString(),
      expires_at_ms: expiresMs,
      stops
    };
    const map = readDemoSessionsMap();
    map[sessionId] = demoDoc;
    writeDemoSessionsMap(map, sessionId);
    return demoDoc;
  }

  const sessionRef = doc(collection(db, COLLECTION_NAME));
  const payload = {
    ...(localDeliveryEnabled ? { managed_notifications: true } : {}),
    owner_uid: user.uid,
    store_name: storeName,
    date,
    rider_name: riderName.trim(),
    status: "active",
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
    expires_at: Timestamp.fromMillis(expiresMs),
    expires_at_ms: expiresMs,
    stops,
    // Rules only accept rider progress for these order ids (see stop_status in firestore.rules).
    stop_ids: stops.map((stop) => stop.orderId)
  };

  await setDoc(sessionRef, payload);
  return { id: sessionRef.id, ...payload, created_at: now.toISOString() };
}

/**
 * Subscribes a mobile rider (unauthenticated or authenticated) to a single delivery session doc.
 */
export function listenToDeliverySession(sessionId, onData, onError, { rider = false } = {}) {
  if (!sessionId) {
    onData(null);
    return () => {};
  }

  if (isDemoSessionId(sessionId)) {
    const emitDemo = () => {
      const map = readDemoSessionsMap();
      onData(map[sessionId] || null);
    };
    emitDemo();
    return subscribeDemoChannel(emitDemo);
  }

  const sessionRef = doc(db, COLLECTION_NAME, sessionId);
  let sessionData; // undefined until the first snapshot, null when missing
  let statuses = null; // null until the first stop_status snapshot
  // Hold the session back until progress records arrive, so stale stop statuses are never shown.
  const emit = () => {
    if (!sessionData || statuses === null) return;
    onData(mergeStopStatuses(sessionData, statuses));
  };

  const unsubSession = onSnapshot(
    sessionRef,
    { includeMetadataChanges: rider },
    (snap) => {
      // A saved link may have been revoked since the previous visit.
      if (rider && snap.metadata.fromCache) return;
      if (!snap.exists()) {
        sessionData = null;
        onData(null);
        return;
      }
      sessionData = { id: snap.id, ...snap.data() };
      if (rider && (sessionData.status !== "active" || sessionData.expires_at.toMillis() <= Date.now())) {
        sessionData = null;
        onData(null);
        return;
      }
      emit();
    },
    (err) => {
      sessionData = undefined;
      console.error("Delivery session listener error:", err);
      if (onError) onError(err);
    }
  );
  const unsubStatuses = listenToStopStatuses(
    sessionId,
    (map) => {
      statuses = map;
      emit();
    },
    () => {
      // The session listener reports the real problem; just don't block on progress records.
      if (statuses === null) {
        statuses = {};
        emit();
      }
    }
  );
  return () => {
    unsubSession();
    unsubStatuses();
  };
}

function stopStatusRef(sessionId, orderId) {
  return doc(db, COLLECTION_NAME, sessionId, STOP_STATUS_COLLECTION, String(orderId));
}

const STOP_STATUS_MAX_RETRIES = 8;

// A Firestore listener stops for good after an error. The rules read the parent trip to allow
// this listener, so it is refused if it starts before a brand-new trip reaches the server (or
// during a network hiccup). Retry with backoff so rider updates keep reaching the POS.
function listenToStopStatuses(sessionId, onMap, onError) {
  let unsub = () => {};
  let stopped = false;
  let retryTimer = null;
  let attempt = 0;

  const start = () => {
    unsub = onSnapshot(
      collection(db, COLLECTION_NAME, sessionId, STOP_STATUS_COLLECTION),
      (snap) => {
        attempt = 0;
        const map = {};
        snap.forEach((d) => {
          map[d.id] = d.data();
        });
        onMap(map);
      },
      (err) => {
        console.warn("Stop status listener note:", err?.code || err?.message);
        if (onError) onError(err);
        if (stopped || attempt >= STOP_STATUS_MAX_RETRIES) return;
        const delay = Math.min(30000, 1000 * 2 ** attempt);
        attempt += 1;
        retryTimer = setTimeout(() => {
          if (!stopped) start();
        }, delay);
      }
    );
  };

  start();
  return () => {
    stopped = true;
    clearTimeout(retryTimer);
    unsub();
  };
}

/**
 * Records one stop's delivery status ("Delivered" | "Pending") in the stop_status subcollection.
 * The session document itself is never rewritten by riders, only this tiny validated record.
 */
export async function updateSessionStopStatus(sessionId, orderId, nextStatus) {
  if (!sessionId || !orderId) return;
  const normalized = nextStatus === "Delivered" ? "Delivered" : "Pending";
  const deliveredAt = normalized === "Delivered" ? new Date().toISOString() : null;

  if (isDemoSessionId(sessionId)) {
    return mutateDemoSession(sessionId, "rider-status", { orderId, status: normalized });
  }
  if (localDeliveryEnabled) {
    return mutateDelivery("rider-status", { sessionId, orderId, status: normalized });
  }

  try {
    await setDoc(stopStatusRef(sessionId, orderId), {
      status: normalized,
      delivered_at: deliveredAt,
      updated_at: serverTimestamp()
    });
  } catch (err) {
    if (err?.code === "permission-denied") {
      throw new Error(
        "This delivery trip has ended or expired, or the link can't take updates. Ask the store for a new link."
      );
    }
    throw err;
  }
}

/**
 * Listens to active delivery sessions owned by the current POS store so rider updates sync to orders.
 */
export function listenToActiveDeliverySessions({ user, isDemoMode = false }, onData, onError) {
  if (isDemoMode) {
    const emitActiveDemo = () => {
      const map = readDemoSessionsMap();
      const nowMs = Date.now();
      const active = Object.values(map).filter(
        (s) => s && s.status === "active" && (!s.expires_at_ms || s.expires_at_ms > nowMs)
      );
      onData(active);
    };
    emitActiveDemo();
    return subscribeDemoChannel(emitActiveDemo);
  }

  if (!user) {
    onData([]);
    return () => {};
  }

  const qSessions = query(
    collection(db, COLLECTION_NAME),
    where("owner_uid", "==", user.uid),
    where("status", "==", "active")
  );

  const sessionsById = new Map();
  const statusSubs = new Map(); // sessionId -> { map: null | {orderId: record}, unsub }
  let sessionsLoaded = false;
  // A session is only emitted once its progress records have loaded: the POS copies stop status
  // back into orders, so a stale status must never reach it.
  const emit = () => {
    if (!sessionsLoaded) return;
    const list = [];
    sessionsById.forEach((data, id) => {
      const sub = statusSubs.get(id);
      if (!sub || sub.map === null) return;
      list.push(mergeStopStatuses({ id, ...data }, sub.map));
    });
    onData(list);
  };

  const unsubSessions = onSnapshot(
    qSessions,
    // Metadata changes tell us when a just-created trip has been saved on the server.
    { includeMetadataChanges: true },
    (snapshot) => {
      const nowMs = Date.now();
      const seen = new Set();
      snapshot.forEach((d) => {
        const data = d.data();
        if (data.expires_at_ms && data.expires_at_ms <= nowMs) return;
        seen.add(d.id);
        sessionsById.set(d.id, data);
        // Don't listen for rider progress until the trip exists on the server: the rules check
        // the trip, and a refused listener would never receive the rider's updates.
        if (!statusSubs.has(d.id) && !d.metadata.hasPendingWrites) {
          const entry = { map: null, unsub: () => {} };
          statusSubs.set(d.id, entry);
          entry.unsub = listenToStopStatuses(
            d.id,
            (map) => {
              entry.map = map;
              emit();
            },
            () => {
              if (entry.map === null) {
                entry.map = {};
                emit();
              }
            }
          );
        }
      });
      [...sessionsById.keys()].forEach((id) => {
        if (seen.has(id)) return;
        sessionsById.delete(id);
        statusSubs.get(id)?.unsub();
        statusSubs.delete(id);
      });
      sessionsLoaded = true;
      emit();
    },
    (err) => {
      console.warn("Active delivery sessions listener note:", err?.code || err?.message);
      if (onError) onError(err);
    }
  );
  return () => {
    unsubSessions();
    statusSubs.forEach((entry) => entry.unsub());
    statusSubs.clear();
    sessionsById.clear();
  };
}

/**
 * Ends an active delivery session (marks status as "completed") so the rider link locks cleanly.
 */
export async function endDeliverySession(sessionId) {
  if (!sessionId) return;

  if (isDemoSessionId(sessionId)) {
    return mutateDemoSession(sessionId, "close", {});
  }
  if (localDeliveryEnabled) {
    return mutateDelivery("close", { sessionId });
  }

  const sessionRef = doc(db, COLLECTION_NAME, sessionId);
  await updateDoc(sessionRef, {
    status: "completed",
    updated_at: serverTimestamp()
  });
}

/**
 * Helper used when seller updates an order status manually on the POS while a live session is active.
 */
export async function syncOrderStatusToSessionDoc(sessionId, orderId, nextStatus) {
  if (!sessionId || !orderId) return;
  try {
    if (isDemoSessionId(sessionId)) {
      mutateDemoSession(sessionId, "pos-status", { orderId, status: nextStatus });
      return;
    }
    if (localDeliveryEnabled) {
      await mutateDelivery("pos-status", { sessionId, orderId, status: nextStatus });
      return;
    }
    const [snap, statusSnap] = await Promise.all([
      getDoc(doc(db, COLLECTION_NAME, sessionId)),
      getDoc(stopStatusRef(sessionId, orderId))
    ]);
    if (!snap.exists()) return;
    const data = snap.data();
    if (data.status !== "active") return;
    const stop = (data.stops || []).find((s) => s.orderId === orderId);
    if (!stop) return;
    // The progress record, when present, is the truth; the stop's own status is only the initial value.
    const currentStatus = statusSnap.exists() ? statusSnap.data().status : stop.status;
    if (currentStatus !== nextStatus) {
      await updateSessionStopStatus(sessionId, orderId, nextStatus);
    }
  } catch (err) {
    console.warn("Session stop mirror note:", err?.message);
  }
}

/**
 * Mirrors edited order customer name, address, and delivery notes into an active delivery session.
 */
export async function syncOrderDetailsToSessionDoc(sessionId, orderId, details) {
  if (!sessionId || !orderId || !details) return;
  const applyStopPatch = (stops = []) =>
    stops.map((st) =>
      st.orderId === orderId
        ? {
            ...st,
            customer_name: details.customer_name || st.customer_name,
            address: details.address || st.address,
            delivery_notes:
              details.delivery_notes !== undefined
                ? details.delivery_notes
                : st.delivery_notes
          }
        : st
    );

  try {
    if (isDemoSessionId(sessionId)) {
      mutateDemoSession(sessionId, "details", { ...details, orderId });
      return;
    }
    if (localDeliveryEnabled) {
      await mutateDelivery("details", { sessionId, orderId, details });
      return;
    }

    const sessionRef = doc(db, COLLECTION_NAME, sessionId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(sessionRef);
      if (!snap.exists()) return;
      const data = snap.data();
      if (data.status !== "active") return;
      const hasStop = (data.stops || []).some((s) => s.orderId === orderId);
      if (!hasStop) return;
      tx.update(sessionRef, {
        stops: applyStopPatch(data.stops),
        updated_at: serverTimestamp()
      });
    });
  } catch (err) {
    console.warn("Session order details mirror note:", err?.message);
  }
}
