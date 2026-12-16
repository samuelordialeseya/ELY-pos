import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc
} from "firebase/firestore";
import { db } from "../firebaseClient";
import { getStorePaths } from "./dbPaths";
import { roundWeight, isDeliveryOrder, isWeightUnit } from "../utils/moneyUtils";

async function commitOfflineSafe(commitPromise) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    commitPromise.catch((err) =>
      console.warn("Offline pre-order write queued:", err?.code || err?.message)
    );
    return;
  }
  await commitPromise;
}

/**
 * Normalizes pre-order items for weight-only storage (no prices stored until Thursday POS weighing).
 */
export function normalizePreOrderItems(items = []) {
  return (Array.isArray(items) ? items : []).map((it, idx) => {
    const unit = it.unit || "kg";
    const qty = roundWeight(it.requested_qty !== undefined ? it.requested_qty : it.quantity);
    return {
      cartId: it.cartId || `po-it-${Date.now()}-${idx}`,
      productId: it.productId || null,
      name: String(it.name || "Item").trim(),
      unit,
      category: it.category || "Produce",
      special_flag: it.special_flag || "",
      requested_qty: qty,
      needs_weighing: isWeightUnit(unit)
    };
  });
}

/**
 * Real-time listener for store pre-orders.
 */
export function listenToPreOrders(user, isOwnerAccount, onData, onError, onMeta) {
  if (!user) return () => {};
  const { preOrdersPath } = getStorePaths(user, isOwnerAccount);

  const qPreOrders = query(
    collection(db, preOrdersPath),
    orderBy("created_at", "desc")
  );

  return onSnapshot(
    qPreOrders,
    { includeMetadataChanges: true },
    (snapshot) => {
      const list = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() });
      });
      onData(list);
      onMeta?.({
        fromCache: snapshot.metadata.fromCache,
        pendingCount: snapshot.docs.filter((item) => item.metadata.hasPendingWrites).length
      });
    },
    (err) => {
      console.error("Pre-orders listener error:", err);
      if (onError) onError(err);
    }
  );
}

/**
 * Creates or updates a pre-order document (weights/quantities only, no pricing).
 */
export async function savePreOrderRecord(user, isOwnerAccount, preOrderData, existingId = null) {
  const { preOrdersPath } = getStorePaths(user, isOwnerAccount);
  const nowIso = new Date().toISOString();
  const trimmedAddress = String(preOrderData.address || "").trim() || "Walk-in";
  const isDelivery = isDeliveryOrder({ address: trimmedAddress });

  const payload = {
    customer_name: String(preOrderData.customer_name || "").trim() || "Customer",
    address: trimmedAddress,
    delivery_notes: isDelivery ? String(preOrderData.delivery_notes || "").trim() : "",
    order_type: isDelivery ? "delivery" : "pos",
    target_date: preOrderData.target_date || "",
    items: normalizePreOrderItems(preOrderData.items),
    updated_at: nowIso
  };

  if (existingId) {
    const docRef = doc(db, preOrdersPath, existingId);
    // A stale edit must neither recreate a deleted request nor reopen a paid one.
    await commitOfflineSafe(updateDoc(docRef, payload));
    return existingId;
  }

  const newRef = doc(collection(db, preOrdersPath));
  await commitOfflineSafe(
    setDoc(newRef, {
      ...payload,
      status: "pending",
      fulfilled_order_id: null,
      fulfilled_at: null,
      created_at: nowIso
    })
  );
  return newRef.id;
}

/**
 * Marks a pre-order as fulfilled after Thursday POS checkout.
 */
export async function markPreOrderFulfilled(user, isOwnerAccount, preOrderId, fulfilledOrderId = null) {
  if (!preOrderId) return;
  const { preOrdersPath } = getStorePaths(user, isOwnerAccount);
  const nowIso = new Date().toISOString();
  await commitOfflineSafe(
    updateDoc(doc(db, preOrdersPath, preOrderId), {
      status: "fulfilled",
      fulfilled_order_id: fulfilledOrderId,
      fulfilled_at: nowIso,
      updated_at: nowIso
    })
  );
}

/**
 * Restores a fulfilled pre-order back to pending (e.g. if cashier clicks Undo Checkout).
 */
export async function reopenPreOrderRecord(user, isOwnerAccount, preOrderId) {
  if (!preOrderId) return;
  const { preOrdersPath } = getStorePaths(user, isOwnerAccount);
  await commitOfflineSafe(
    updateDoc(doc(db, preOrdersPath, preOrderId), {
      status: "pending",
      fulfilled_order_id: null,
      fulfilled_at: null,
      updated_at: new Date().toISOString()
    })
  );
}

/**
 * Permanently deletes a pre-order record.
 */
export async function deletePreOrderRecord(user, isOwnerAccount, preOrderId) {
  if (!preOrderId) return;
  const { preOrdersPath } = getStorePaths(user, isOwnerAccount);
  await commitOfflineSafe(deleteDoc(doc(db, preOrdersPath, preOrderId)));
}

/**
 * Aggregates pending pre-orders into a consolidated market buying list (weights/counts only).
 */
export function buildBuyingSummary(preOrders = []) {
  const map = new Map();

  preOrders.forEach((po) => {
    if (!po || po.status === "fulfilled") return;
    const items = Array.isArray(po.items) ? po.items : [];
    items.forEach((it) => {
      const unit = it.unit || "kg";
      const name = String(it.name || "Item").trim();
      const key = `${(it.productId || name).toLowerCase()}::${unit.toLowerCase()}`;
      const qty = roundWeight(it.requested_qty !== undefined ? it.requested_qty : it.quantity);

      if (!map.has(key)) {
        map.set(key, {
          key,
          productId: it.productId || null,
          name,
          unit,
          category: it.category || "Produce",
          special_flag: it.special_flag || "",
          totalRequestedQty: 0,
          unweighedCount: 0,
          orderCount: 0,
          customers: []
        });
      }

      const entry = map.get(key);
      entry.orderCount += 1;
      if (qty > 0) {
        entry.totalRequestedQty = roundWeight(entry.totalRequestedQty + qty);
      } else {
        entry.unweighedCount += 1;
      }
      entry.customers.push({
        preOrderId: po.id,
        customerName: po.customer_name || "Customer",
        qty,
        unit
      });
    });
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}
