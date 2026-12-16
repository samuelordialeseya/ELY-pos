import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  where, 
  getDocs, 
  onSnapshot, 
  doc, 
  writeBatch, 
  updateDoc, 
  increment 
} from "firebase/firestore";
import { getLocalDateKey } from "../data/demoSeed";
import { db } from "../firebaseClient";
import { waitForRegisterWrite } from "./registerWrite";
import { getStorePaths } from "./dbPaths";
import { prepareSaleStatsBatch, prepareRollbackStatsBatch } from "./statsService";

// In-memory caches for historical date and date-range lookups to avoid repeat Firestore reads
const historicalOrdersCache = new Map();
const historicalRangeCache = new Map();

function invalidateDateCaches(ordersPath, dateKey) {
  if (dateKey) {
    historicalOrdersCache.delete(ordersPath + ":" + dateKey);
  }
  historicalRangeCache.clear();
}

async function commitRegisterBatch(batch, ordersPath, date, id, onQueued) {
  const commit = batch.commit();
  const invalidate = () => invalidateDateCaches(ordersPath, date);
  await waitForRegisterWrite(commit, onQueued && ((pending) => {
    // Offline history can contain optimistic records until Firestore accepts or rejects them.
    pending.then(invalidate, invalidate);
    onQueued(pending, id);
  }));
  invalidate();
}

/**
 * Resolves immediately when browser is offline so Firestore IndexedDB queued writes
 * never block checkout/undo UI, while still awaiting normally when online.
 */
async function commitOfflineSafe(commitPromise) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    commitPromise.catch((err) =>
      console.warn("Offline write queued:", err?.code || err?.message)
    );
    return;
  }
  await commitPromise;
}

// The whole business day feeds totals and delivery. Keep a separate, bounded
// recent feed for prior dates and older orders that lack raw_date.
export function listenToActiveOrders(user, isOwnerAccount, onData, onError, onMeta) {
  if (!user) return () => {};
  const { ordersPath } = getStorePaths(user, isOwnerAccount);
  const orders = collection(db, ordersPath);
  const start = getLocalDateKey(new Date());
  const feeds = [
    query(orders, where("raw_date", ">=", start)),
    query(orders, orderBy("created_at", "desc"), limit(50))
  ];
  const snapshots = [null, null];
  const unsubscribe = feeds.map((feed, index) => onSnapshot(
    feed, { includeMetadataChanges: true }, (snapshot) => {
      snapshots[index] = snapshot;
      if (snapshots.includes(null)) return;
      const [current, recent] = snapshots;
      // Use only the current feed for today's dated orders, including deletes.
      const docs = [...current.docs, ...recent.docs.filter((item) => {
        const day = item.get("raw_date");
        return !day || day < start;
      })];
      const list = docs.map((item) => ({ id: item.id, ...item.data() }));
      list.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
      onData(list);
      onMeta?.({
        fromCache: snapshots.some((snap) => snap.metadata.fromCache),
        pendingCount: docs.filter((item) => item.metadata.hasPendingWrites).length
      });
    }, onError
  ));
  return () => unsubscribe.forEach((stop) => stop());
}

/**
 * On-demand query for historical orders by specific calendar date (e.g. History view & Delivery Manifest).
 * Leverages in-memory cache + IndexedDB to minimize cloud reads.
 */
export async function fetchOrdersByDate(user, isOwnerAccount, dateKey, forceRefresh = false) {
  if (!user || !dateKey) return [];
  
  const { ordersPath } = getStorePaths(user, isOwnerAccount);
  const cacheKey = ordersPath + ":" + dateKey;
  if (!forceRefresh && historicalOrdersCache.has(cacheKey)) {
    return historicalOrdersCache.get(cacheKey);
  }

  try {
    const qByDate = query(
      collection(db, ordersPath),
      where("raw_date", "==", dateKey)
    );
    const snap = await getDocs(qByDate);
    const dateOrders = [];
    snap.forEach((d) => {
      dateOrders.push({ id: d.id, ...d.data() });
    });

    // Cache results for the session
    historicalOrdersCache.set(cacheKey, dateOrders);
    return dateOrders;
  } catch (err) {
    console.error(`Failed to fetch orders for ${dateKey}:`, err);
    return [];
  }
}

/**
 * On-demand query for orders across a date range (YYYY-MM-DD start to YYYY-MM-DD end).
 * Fixes the v1 50-order truncation bug on 7-Day and Monthly analytics dashboards.
 */
export async function fetchOrdersByDateRange(user, isOwnerAccount, startDate, endDate, forceRefresh = false) {
  if (!user || !startDate || !endDate) return [];
  const { ordersPath } = getStorePaths(user, isOwnerAccount);
  const cacheKey = `${ordersPath}:${startDate}_${endDate}`;

  if (!forceRefresh && historicalRangeCache.has(cacheKey)) {
    return historicalRangeCache.get(cacheKey);
  }

  try {
    const qRange = query(
      collection(db, ordersPath),
      where("raw_date", ">=", startDate),
      where("raw_date", "<=", endDate)
    );
    const snap = await getDocs(qRange);
    const rangeOrders = [];
    snap.forEach((d) => {
      rangeOrders.push({ id: d.id, ...d.data() });
    });

    historicalRangeCache.set(cacheKey, rangeOrders);
    return rangeOrders;
  } catch (err) {
    console.error(`Failed to fetch orders for range ${startDate}..${endDate}:`, err);
    return [];
  }
}

/**
 * Atomically commits a completed transaction:
 * 1. Creates order document
 * 2. Increments global customer queue count
 * 3. Updates pre-aggregated daily stats
 */
export async function createOrderAtomic(user, isOwnerAccount, orderData, onQueued) {
  const { ordersPath, settingsDocRef, statsPath, preOrdersPath } = getStorePaths(user, isOwnerAccount);
  const newOrderRef = doc(collection(db, ordersPath));
  const batch = writeBatch(db);

  // 1. Write Order Doc
  batch.set(newOrderRef, orderData);
  if (orderData.pre_order_id) {
    const now = new Date().toISOString();
    batch.update(doc(db, preOrdersPath, orderData.pre_order_id), {
      status: "fulfilled", fulfilled_order_id: newOrderRef.id, fulfilled_at: now, updated_at: now
    });
  }

  // 2. Increment customer queue number
  batch.set(settingsDocRef, { customer_count: increment(1) }, { merge: true });

  // 3. Pre-aggregate daily analytics
  const itemsCount = (orderData.items || []).reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
  prepareSaleStatsBatch(batch, statsPath, orderData.raw_date, orderData.total, itemsCount);

  await commitRegisterBatch(batch, ordersPath, orderData.raw_date, newOrderRef.id, onQueued);

  return newOrderRef.id;
}

/**
 * Atomically rolls back a transaction when cashier taps "Undo":
 * 1. Deletes order document
 * 2. Decrements customer counter
 * 3. Reverses daily stats totals
 */
export async function undoOrderAtomic(user, isOwnerAccount, orderId, orderData, onQueued) {
  const { ordersPath, settingsDocRef, statsPath, preOrdersPath } = getStorePaths(user, isOwnerAccount);
  const batch = writeBatch(db);

  // 1. Delete order doc
  batch.delete(doc(db, ordersPath, orderId));
  const preOrderId = orderData?.pre_order_id || orderData?.preOrder?.id;
  if (preOrderId) {
    batch.update(doc(db, preOrdersPath, preOrderId), {
      status: "pending", fulfilled_order_id: null, fulfilled_at: null,
      updated_at: new Date().toISOString(), last_undo_order_id: orderId
    });
  }

  // 2. Decrement customer count
  batch.set(settingsDocRef, { customer_count: increment(-1) }, { merge: true });

  // 3. Roll back stats
  if (orderData && orderData.raw_date) {
    const itemsCount = (orderData.items || []).reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
    prepareRollbackStatsBatch(batch, statsPath, orderData.raw_date, orderData.total, itemsCount);
  }

  await commitRegisterBatch(batch, ordersPath, orderData?.raw_date, orderId, onQueued);
}

/**
 * Permanently deletes an order from history and rolls back daily stats if orderData is provided.
 */
export async function deleteOrderRecord(user, isOwnerAccount, orderId, rawDate, orderData = null) {
  const { ordersPath, statsPath } = getStorePaths(user, isOwnerAccount);
  const orderDocRef = doc(db, ordersPath, orderId);
  const batch = writeBatch(db);
  batch.delete(orderDocRef);

  const targetDate = rawDate || orderData?.raw_date;
  if (orderData && targetDate && orderData.total !== undefined) {
    const itemsCount = (orderData.items || []).reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
    prepareRollbackStatsBatch(batch, statsPath, targetDate, orderData.total, itemsCount);
  }

  await commitOfflineSafe(batch.commit());
  invalidateDateCaches(ordersPath, targetDate);
}

/**
 * Toggles an order's fulfillment / delivery status.
 */
export async function updateOrderStatus(user, isOwnerAccount, orderId, newStatus, rawDate) {
  const { ordersPath } = getStorePaths(user, isOwnerAccount);
  await commitOfflineSafe(updateDoc(doc(db, ordersPath, orderId), { status: newStatus }));
  invalidateDateCaches(ordersPath, rawDate);
}

/**
 * Updates an order's customer name, address, delivery notes, and derived order_type.
 */
export async function updateOrderDetails(user, isOwnerAccount, orderId, updates, rawDate) {
  const { ordersPath } = getStorePaths(user, isOwnerAccount);
  const payload = {
    customer_name: updates.customer_name,
    address: updates.address,
    delivery_notes: updates.delivery_notes ?? "",
    order_type: updates.order_type
  };
  await commitOfflineSafe(updateDoc(doc(db, ordersPath, orderId), payload));
  invalidateDateCaches(ordersPath, rawDate);
}
