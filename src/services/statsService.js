import { 
  collection, 
  query, 
  where, 
  getDocs, 
  doc, 
  increment, 
  serverTimestamp 
} from "firebase/firestore";
import { db } from "../firebaseClient";
import { getStorePaths } from "./dbPaths";
import { getOrderDateKey } from "../utils/dateUtils";
import { roundCentavos, roundWeight, isDeliveryOrder } from "../utils/moneyUtils";

/**
 * Pre-aggregates daily POS transaction metrics into compact summary documents (daily_stats/{dateKey}).
 * This enables the Analytics Dashboard to load in milliseconds with 1-30 reads instead of querying
 * hundreds or thousands of raw customer order documents.
 */

export function prepareSaleStatsBatch(batch, statsPath, dateKey, totalAmount, itemsCount) {
  if (!dateKey) return;
  const statsDocRef = doc(db, statsPath, dateKey);
  batch.set(statsDocRef, {
    date: dateKey,
    revenue: increment(roundCentavos(totalAmount)),
    orders_count: increment(1),
    items_sold: increment(roundWeight(itemsCount)),
    updated_at: serverTimestamp()
  }, { merge: true });
}

export function prepareRollbackStatsBatch(batch, statsPath, dateKey, totalAmount, itemsCount) {
  if (!dateKey) return;
  const statsDocRef = doc(db, statsPath, dateKey);
  batch.set(statsDocRef, {
    revenue: increment(-roundCentavos(totalAmount)),
    orders_count: increment(-1),
    items_sold: increment(-roundWeight(itemsCount)),
    updated_at: serverTimestamp()
  }, { merge: true });
}

/**
 * Fetches pre-aggregated daily summaries across a date range.
 * Results are automatically cached in IndexedDB.
 */
export async function fetchStatsRange(user, isOwnerAccount, startDate, endDate) {
  if (!user || !startDate || !endDate) return [];
  const { statsPath } = getStorePaths(user, isOwnerAccount);
  
  try {
    const qStats = query(
      collection(db, statsPath),
      where("date", ">=", startDate),
      where("date", "<=", endDate)
    );
    const snap = await getDocs(qStats);
    const stats = [];
    snap.forEach(d => stats.push({ id: d.id, ...d.data() }));
    return stats;
  } catch (err) {
    console.warn("fetchStatsRange note:", err.message);
    return [];
  }
}

/**
 * Computes dashboard aggregates directly from an array of orders with centavo-exact math.
 */
export function computeAggregatesFromOrders(orders) {
  const safeOrders = Array.isArray(orders) ? orders : [];
  const revenue = roundCentavos(
    safeOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  );
  const txCount = safeOrders.length;
  const avg = txCount > 0 ? roundCentavos(revenue / txCount) : 0;
  const itemsSold = roundWeight(
    safeOrders.reduce((sum, o) => {
      return sum + (o.items || []).reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
    }, 0)
  );

  let deliveryCount = 0;
  let deliveryRevenue = 0;
  let walkInCount = 0;
  let walkInRevenue = 0;
  let deliveredCount = 0;
  let pendingDeliveryCount = 0;
  let totalProductLines = 0;

  const itemMap = {};
  safeOrders.forEach(o => {
    const orderTotal = roundCentavos(Number(o.total) || 0);
    if (isDeliveryOrder(o)) {
      deliveryCount += 1;
      deliveryRevenue = roundCentavos(deliveryRevenue + orderTotal);
      if (o.status === "Delivered") {
        deliveredCount += 1;
      } else {
        pendingDeliveryCount += 1;
      }
    } else {
      walkInCount += 1;
      walkInRevenue = roundCentavos(walkInRevenue + orderTotal);
    }

    const items = o.items || [];
    totalProductLines += items.length;

    items.forEach(it => {
      const key = it.name || "Unknown";
      if (!itemMap[key]) {
        itemMap[key] = { name: key, qty: 0, revenue: 0, unit: it.unit || "units" };
      }
      itemMap[key].qty = roundWeight(itemMap[key].qty + (Number(it.quantity) || 0));
      itemMap[key].revenue = roundCentavos(itemMap[key].revenue + (Number(it.subtotal) || 0));
      if (it.unit) itemMap[key].unit = it.unit;
    });
  });

  const itemBreakdown = Object.values(itemMap).sort((a, b) => b.revenue - a.revenue);
  const topSellers = itemBreakdown.slice(0, 5);
  const maxSellerRev = topSellers.length > 0 ? topSellers[0].revenue : 1;

  const sortedOrders = [...safeOrders].sort((a, b) => {
    const tA = new Date(a.created_at || a.timestamp || a.raw_date || 0).getTime();
    const tB = new Date(b.created_at || b.timestamp || b.raw_date || 0).getTime();
    return tB - tA;
  });

  const formatOrderTime = (ord) => {
    if (!ord) return "";
    if (ord.time) return ord.time;
    const rawTs = ord.created_at || ord.timestamp;
    if (!rawTs) return "";
    const parsed = new Date(rawTs);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" });
  };

  const firstSaleTime = sortedOrders.length > 0
    ? formatOrderTime(sortedOrders[sortedOrders.length - 1])
    : "";
  const lastSaleTime = sortedOrders.length > 0
    ? formatOrderTime(sortedOrders[0])
    : "";

  return {
    revenue,
    txCount,
    avg,
    itemsSold,
    deliveryCount,
    deliveryRevenue,
    walkInCount,
    walkInRevenue,
    deliveredCount,
    pendingDeliveryCount,
    totalProductLines,
    topSellers,
    itemBreakdown,
    maxSellerRev,
    firstSaleTime,
    lastSaleTime,
    recentOrders: sortedOrders.slice(0, 5)
  };
}

/**
 * Builds an End-of-Day Z-Reading closing summary object from a list of orders.
 */
export function computeDailyClosing(orders, day) {
  const fullDay = orders.filter((order) => (order.raw_date || getOrderDateKey(order)) === day);
  return computeClosingSummary(fullDay, day);
}

// The history list may still show a previous date while the new query loads.
// Never use that list (or a cached error converted to []) for a closing report.
export async function readPastClosing(user, isOwnerAccount, day) {
  const { ordersPath } = getStorePaths(user, isOwnerAccount);
  const snap = await getDocs(query(collection(db, ordersPath), where("raw_date", "==", day)));
  const report = computeDailyClosing(snap.docs.map((item) => item.data()), day);
  return { ...report, provisional: snap.metadata.fromCache || snap.metadata.hasPendingWrites };
}

export function computeClosingSummary(orders, rangeLabel = "Today", generatedAt = null) {
  const agg = computeAggregatesFromOrders(orders);
  return {
    rangeLabel,
    generatedAt:
      generatedAt ||
      new Date().toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }),
    revenue: agg.revenue,
    txCount: agg.txCount,
    avg: agg.avg,
    itemsSold: agg.itemsSold,
    totalProductLines: agg.totalProductLines,
    walkInCount: agg.walkInCount,
    walkInRevenue: agg.walkInRevenue,
    deliveryCount: agg.deliveryCount,
    deliveryRevenue: agg.deliveryRevenue,
    deliveredCount: agg.deliveredCount,
    pendingDeliveryCount: agg.pendingDeliveryCount,
    firstSaleTime: agg.firstSaleTime,
    lastSaleTime: agg.lastSaleTime,
    itemBreakdown: agg.itemBreakdown
  };
}
