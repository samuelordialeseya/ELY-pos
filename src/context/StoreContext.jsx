/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from "react";
import { onSnapshot, setDoc } from "firebase/firestore";
import { useAuth } from "./AuthContext";
import { DEMO_PRODUCTS, getDemoOrders, getDemoPreOrders, getLocalDateKey } from "../data/demoSeed";
import { DEFAULT_RECEIPT_CONFIG } from "../data/receiptConfig";
import { getStorePaths } from "../services/dbPaths";
import {
  listenToActiveOrders,
  fetchOrdersByDate,
  fetchOrdersByDateRange,
  deleteOrderRecord,
  updateOrderStatus,
  updateOrderDetails
} from "../services/orderService";
import {
  listenToPreOrders,
  savePreOrderRecord,
  markPreOrderFulfilled,
  reopenPreOrderRecord,
  deletePreOrderRecord,
  normalizePreOrderItems
} from "../services/preOrderService";
import {
  listenToProducts,
  addProductRecord,
  updateProductRecord,
  deleteProductRecord
} from "../services/productService";
import {
  listenToActiveDeliverySessions,
  syncOrderStatusToSessionDoc,
  syncOrderDetailsToSessionDoc
} from "../services/deliverySessionService";
import { computeAggregatesFromOrders } from "../services/statsService";
import { getOrderDateKey } from "../utils/dateUtils";
import { isDeliveryOrder } from "../utils/moneyUtils";
import { diffStopStatuses } from "../services/deliveryStopStatus";
import { playDeliveryChime, unlockDeliveryChime } from "../utils/deliveryChime";

const StoreContext = createContext(null);
const DEMO_PREORDERS_STORAGE_KEY = "elypos_demo_preorders";

function loadDemoPreOrders() {
  try {
    const raw = localStorage.getItem(DEMO_PREORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return getDemoPreOrders();
}

export function StoreProvider({ children, showToast }) {
  const { user, isDemoMode, isOwnerAccount } = useAuth();

  // Separate demo vs cloud state so switching modes never requires synchronous setState in useEffect
  const [demoFruits, setDemoFruits] = useState(() => DEMO_PRODUCTS);
  const [demoOrders, setDemoOrders] = useState(() => getDemoOrders());
  const [demoPreOrders, setDemoPreOrders] = useState(() => loadDemoPreOrders());
  const [demoCustomerCount, setDemoCustomerCount] = useState(5);

  const [cloudFruits, setCloudFruits] = useState([]);
  const [cloudOrders, setCloudOrders] = useState([]);
  const [cloudPreOrders, setCloudPreOrders] = useState([]);
  const [pastDateOrders, setPastDateOrders] = useState([]);
  const [rangeOrders, setRangeOrders] = useState([]);
  const [cloudCustomerCount, setCloudCustomerCount] = useState(1);
  const [showSetupWizard, setShowSetupWizard] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(DEMO_PREORDERS_STORAGE_KEY, JSON.stringify(demoPreOrders));
    } catch {
      // Ignore storage quota errors
    }
  }, [demoPreOrders]);

  // Real browser connectivity + Firestore cache/pending metadata tracking
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [productsMeta, setProductsMeta] = useState({ fromCache: true, pendingCount: 0 });
  const [preOrdersMeta, setPreOrdersMeta] = useState({ fromCache: true, pendingCount: 0 });
  const [ordersMeta, setOrdersMeta] = useState({ fromCache: true, pendingCount: 0 });
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [activeDeliverySessions, setActiveDeliverySessions] = useState([]);
  const syncingStopOrderIdsRef = useRef(new Set());
  const pendingSessionMirrorRef = useRef(new Map());
  const seenStopStatusRef = useRef(new Map());
  // orderId -> time until which a status change came from this POS (no chime for our own taps)
  const posToggledStopsRef = useRef(new Map());

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Filters & dates
  const [filterDate, setFilterDate] = useState(() => getLocalDateKey(new Date()));
  const [dashboardRange, setDashboardRange] = useState("today");
  const [dashboardCustomDate, setDashboardCustomDate] = useState(() => getLocalDateKey(new Date()));

  // Store identity & receipt branding
  const [customStoreName, setCustomStoreName] = useState(() => {
    const saved = localStorage.getItem("elypos_store_name");
    return saved && saved !== "ElyPOS" ? saved : "";
  });
  const [customStoreType, setCustomStoreType] = useState(() => localStorage.getItem("elypos_store_type") || "");
  const [demoStoreName, setDemoStoreName] = useState(() => localStorage.getItem("elypos_demo_store_name") || "Fresh Express Demo");
  const [demoStoreType, setDemoStoreType] = useState(() => localStorage.getItem("elypos_demo_store_type") || "Fresh Produce");

  const storeName = useMemo(() => {
    if (isDemoMode) return demoStoreName;
    if (customStoreName) return customStoreName;
    if (user?.displayName) return user.displayName;
    return isOwnerAccount ? "Ely's Store" : "My Store";
  }, [isDemoMode, demoStoreName, customStoreName, user, isOwnerAccount]);

  const storeType = isDemoMode ? demoStoreType : customStoreType || "Fresh Produce";

  const setStoreIdentity = useCallback((newName, newType) => {
    if (isDemoMode) {
      localStorage.setItem("elypos_demo_store_name", newName);
      localStorage.setItem("elypos_demo_store_type", newType);
      setDemoStoreName(newName);
      setDemoStoreType(newType);
      return;
    }
    localStorage.setItem("elypos_store_name", newName);
    localStorage.setItem("elypos_store_type", newType);
    setCustomStoreName(newName);
    setCustomStoreType(newType);
  }, [isDemoMode]);

  const [cloudPriceList, setCloudPriceList] = useState({ version: 0, updatedAt: null });
  const [demoPriceList, setDemoPriceList] = useState({ version: 0, updatedAt: null });
  const priceList = isDemoMode ? demoPriceList : cloudPriceList;
  const [receiptConfig, setReceiptConfig] = useState(() => {
    try {
      const saved = localStorage.getItem("elypos_receipt_config");
      if (saved) return { ...DEFAULT_RECEIPT_CONFIG, ...JSON.parse(saved) };
    } catch (e) {
      console.error("Error reading receipt config:", e);
    }
    return DEFAULT_RECEIPT_CONFIG;
  });

  // Real-time Firestore listeners (Cloud mode only)
  useEffect(() => {
    if (isDemoMode || !user) {
      return;
    }

    const { settingsDocRef } = getStorePaths(user, isOwnerAccount);

    const recordMeta = (setMeta) => (meta) => {
      setMeta(meta);
      if (!meta.fromCache && !meta.pendingCount) setLastSyncedAt(new Date());
    };
    const unsubProducts = listenToProducts(
      user,
      isOwnerAccount,
      (list) => setCloudFruits(list),
      (err) => console.error("Products error:", err),
      recordMeta(setProductsMeta)
    );

    const unsubOrders = listenToActiveOrders(
      user,
      isOwnerAccount,
      (list) => setCloudOrders(list),
      (err) => console.error("Active orders error:", err),
      recordMeta(setOrdersMeta)
    );

    const unsubPreOrders = listenToPreOrders(
      user,
      isOwnerAccount,
      (list) => setCloudPreOrders(list),
      (err) => console.warn("Pre-orders error:", err?.message),
      recordMeta(setPreOrdersMeta)
    );

    const unsubSettings = onSnapshot(
      settingsDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setCloudCustomerCount(data.customer_count || 1);
          setCloudPriceList({
            version: Number(data.pricelist_version) || 0,
            updatedAt: data.pricelist_updated_at?.toDate ? data.pricelist_updated_at.toDate() : null
          });
          if (data.store_name) {
            setCustomStoreName(data.store_name);
            localStorage.setItem("elypos_store_name", data.store_name);
          }
          if (data.store_type) {
            setCustomStoreType(data.store_type);
            localStorage.setItem("elypos_store_type", data.store_type);
          }
          if (data.receipt_config) {
            const merged = { ...DEFAULT_RECEIPT_CONFIG, ...data.receipt_config };
            setReceiptConfig(merged);
            localStorage.setItem("elypos_receipt_config", JSON.stringify(merged));
          }
          if (data.setup_done === true) {
            localStorage.setItem(`elypos_setup_done_${user.uid}`, "true");
            localStorage.setItem("elypos_setup_done", "true");
          } else if (data.setup_done === false) {
            if (localStorage.getItem(`elypos_setup_done_${user.uid}`) !== "true") {
              setShowSetupWizard(true);
            }
          }
        } else if (user?.displayName) {
          setCustomStoreName(user.displayName);
          localStorage.setItem("elypos_store_name", user.displayName);
        }
      },
      (err) => console.error("Settings error:", err)
    );

    return () => {
      unsubProducts();
      unsubOrders();
      unsubPreOrders();
      unsubSettings();
    };
  }, [isDemoMode, user, isOwnerAccount]);

  // Listen to active live delivery sessions (Cloud + Demo mode)
  useEffect(() => {
    if (!isDemoMode && !user) {
      return;
    }
    const unsub = listenToActiveDeliverySessions(
      { user, isDemoMode },
      (sessions) => setActiveDeliverySessions(sessions),
      (err) => console.warn("Delivery sessions error:", err?.message)
    );
    return () => unsub();
  }, [isDemoMode, user]);

  const fruits = useMemo(
    () => (isDemoMode ? demoFruits : (user ? cloudFruits : [])),
    [isDemoMode, demoFruits, user, cloudFruits]
  );
  const activeOrders = useMemo(
    () => (isDemoMode ? demoOrders : (user ? cloudOrders : [])),
    [isDemoMode, demoOrders, user, cloudOrders]
  );
  const preOrders = useMemo(
    () => (isDemoMode ? demoPreOrders : (user ? cloudPreOrders : [])),
    [isDemoMode, demoPreOrders, user, cloudPreOrders]
  );
  const pendingPreOrderCount = useMemo(
    () => preOrders.filter((po) => po.status !== "fulfilled").length,
    [preOrders]
  );
  const customerCount = isDemoMode ? demoCustomerCount : cloudCustomerCount;
  const setCustomerCount = isDemoMode ? setDemoCustomerCount : setCloudCustomerCount;
  const setActiveOrders = isDemoMode ? setDemoOrders : setCloudOrders;
  const visibleDeliverySessions = useMemo(
    () => (isDemoMode || user ? activeDeliverySessions : []),
    [isDemoMode, user, activeDeliverySessions]
  );

  // Sync rider stop status changes from active delivery sessions back into POS orders
  useEffect(() => {
    if (visibleDeliverySessions.length === 0) return;
    const allKnownOrders = [...activeOrders, ...pastDateOrders];
    const ordersById = new Map(allKnownOrders.map((o) => [o.id, o]));

    // If multiple active sessions reference the same orderId, use the newest session only
    // so conflicting sessions never ping-pong order status writes.
    const getSessionOrderTime = (s) => {
      if (typeof s?.expires_at_ms === "number") return s.expires_at_ms;
      const t = new Date(s?.created_at || 0).getTime();
      return Number.isFinite(t) ? t : 0;
    };
    const latestStopByOrderId = new Map();
    const sortedSessions = [...visibleDeliverySessions].sort(
      (a, b) => getSessionOrderTime(b) - getSessionOrderTime(a)
    );
    sortedSessions.forEach((session) => {
      (session.stops || []).forEach((stop) => {
        if (stop?.orderId && !latestStopByOrderId.has(stop.orderId)) {
          latestStopByOrderId.set(stop.orderId, { session, stop });
        }
      });
    });

    const nowMs = Date.now();
    latestStopByOrderId.forEach(({ session, stop }, orderId) => {
      const pendingMirror = pendingSessionMirrorRef.current.get(orderId);
      if (pendingMirror) {
        if (stop.status === pendingMirror.targetStatus || nowMs >= pendingMirror.expiresAt) {
          pendingSessionMirrorRef.current.delete(orderId);
        } else {
          // POS just toggled this order; wait for session mirror write instead of reverting it
          return;
        }
      }

      const order = ordersById.get(orderId);
      if (!order || order.status === stop.status) return;
      if (syncingStopOrderIdsRef.current.has(orderId)) return;

      syncingStopOrderIdsRef.current.add(orderId);

      if (isDemoMode) {
        setDemoOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: stop.status } : o))
        );
        syncingStopOrderIdsRef.current.delete(orderId);
      } else if (user) {
        const targetDate = order.raw_date || session.date;
        updateOrderStatus(user, isOwnerAccount, orderId, stop.status, targetDate)
          .then(() => {
            setPastDateOrders((prev) =>
              prev.map((o) => (o.id === orderId ? { ...o, status: stop.status } : o))
            );
          })
          .catch((err) => console.warn("Sync delivery status failed:", err?.message))
          .finally(() => {
            syncingStopOrderIdsRef.current.delete(orderId);
          });
      } else {
        syncingStopOrderIdsRef.current.delete(orderId);
      }
    });
  }, [visibleDeliverySessions, activeOrders, pastDateOrders, isDemoMode, user, isOwnerAccount]);

  // iPad Safari only plays sound after a tap; unlock on taps (it can lock again after the app sleeps).
  useEffect(() => {
    const unlock = () => unlockDeliveryChime();
    document.addEventListener("pointerdown", unlock, { capture: true, passive: true });
    return () => document.removeEventListener("pointerdown", unlock, { capture: true });
  }, []);

  // Chime and show a message when a rider marks a stop delivered or sets it back to pending.
  useEffect(() => {
    const { seen, changes } = diffStopStatuses(seenStopStatusRef.current, visibleDeliverySessions);
    seenStopStatusRef.current = seen;
    const nowMs = Date.now();
    const riderChanges = changes.filter((change) => {
      const until = posToggledStopsRef.current.get(change.orderId);
      if (until && until > nowMs) return false;
      posToggledStopsRef.current.delete(change.orderId);
      return true;
    });
    if (riderChanges.length === 0) return;

    const delivered = riderChanges.filter((c) => c.status === "Delivered");
    const pending = riderChanges.filter((c) => c.status !== "Delivered");
    playDeliveryChime(delivered.length > 0 ? "delivered" : "pending");
    if (showToast) {
      const describe = (list, verb) =>
        list.length === 1 ? `${list[0].customerName} ${verb}` : `${list.length} stops ${verb}`;
      const parts = [];
      if (delivered.length) parts.push(describe(delivered, "delivered"));
      if (pending.length) parts.push(describe(pending, "set back to pending"));
      showToast(`Rider update: ${parts.join(" · ")}`, pending.length && !delivered.length ? "warning" : "success");
    }
  }, [visibleDeliverySessions, showToast]);

  const todayKey = getLocalDateKey(new Date());

  // Fetch past-date orders asynchronously when filterDate is not today
  useEffect(() => {
    if (isDemoMode || !user || filterDate === todayKey) return;
    let active = true;
    fetchOrdersByDate(user, isOwnerAccount, filterDate).then((fetched) => {
      if (active) setPastDateOrders(fetched);
    });
    return () => {
      active = false;
    };
  }, [filterDate, activeOrders, user, isOwnerAccount, isDemoMode, todayKey]);

  // Derived historyOrders (0 synchronous effect cascades!)
  const historyOrders = useMemo(() => {
    if (isDemoMode || filterDate === todayKey) {
      return activeOrders.filter(
        (o) => (o.raw_date || getOrderDateKey(o)) === filterDate
      );
    }
    return pastDateOrders;
  }, [isDemoMode, filterDate, todayKey, activeOrders, pastDateOrders]);

  // Fetch full range orders when 7-Days or This Month is selected (Fixes v1 50-order cap bug)
  useEffect(() => {
    if (isDemoMode || !user) return;
    if (dashboardRange !== "week" && dashboardRange !== "month") return;

    const endDate = getLocalDateKey(new Date());
    const startDate = (() => {
      const d = new Date();
      if (dashboardRange === "week") {
        d.setDate(d.getDate() - 6);
      } else {
        d.setDate(1);
      }
      return getLocalDateKey(d);
    })();

    let active = true;
    fetchOrdersByDateRange(user, isOwnerAccount, startDate, endDate).then((fetched) => {
      if (active) setRangeOrders(fetched);
    });
    return () => {
      active = false;
    };
  }, [dashboardRange, activeOrders, user, isOwnerAccount, isDemoMode]);

  // Compute Dashboard Aggregates
  const dashAggregates = useMemo(() => {
    const dashToday = getLocalDateKey(new Date());
    const dashWeekStart = (() => {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      return getLocalDateKey(d);
    })();
    const dashMonthStart = (() => {
      const d = new Date();
      d.setDate(1);
      return getLocalDateKey(d);
    })();

    let targetOrders = [];
    if (dashboardRange === "today") {
      targetOrders = activeOrders.filter(
        (o) => (o.raw_date || getOrderDateKey(o)) === dashToday
      );
    } else if (dashboardRange === "week") {
      const source = isDemoMode || rangeOrders.length === 0 ? activeOrders : rangeOrders;
      targetOrders = source.filter((o) => {
        const d = o.raw_date || getOrderDateKey(o);
        return d >= dashWeekStart && d <= dashToday;
      });
    } else if (dashboardRange === "month") {
      const source = isDemoMode || rangeOrders.length === 0 ? activeOrders : rangeOrders;
      targetOrders = source.filter((o) => {
        const d = o.raw_date || getOrderDateKey(o);
        return d >= dashMonthStart && d <= dashToday;
      });
    } else if (dashboardRange === "custom") {
      targetOrders = (filterDate === dashboardCustomDate ? historyOrders : activeOrders).filter(
        (o) => {
          const d = o.raw_date || getOrderDateKey(o);
          return d === dashboardCustomDate;
        }
      );
    }

    return computeAggregatesFromOrders(targetOrders);
  }, [dashboardRange, dashboardCustomDate, activeOrders, historyOrders, rangeOrders, filterDate, isDemoMode]);

  // --- Product Catalog CRUD ---
  const bumpDemoPriceList = useCallback(() => {
    setDemoPriceList((prev) => ({ version: prev.version + 1, updatedAt: new Date() }));
  }, []);

  const handleAddProduct = useCallback(async (productData) => {
    if (isDemoMode) {
      const newProd = { id: `demo-prod-${Date.now()}`, ...productData };
      setDemoFruits((prev) => [...prev, newProd]);
      bumpDemoPriceList();
      showToast("Added to Demo Catalog");
      return;
    }
    try {
      await addProductRecord(user, isOwnerAccount, productData);
      showToast("Added to Inventory");
    } catch (err) {
      showToast("Error: " + err.message, "error");
    }
  }, [isDemoMode, user, isOwnerAccount, showToast, bumpDemoPriceList]);

  const handleUpdateProduct = useCallback(async (id, updates) => {
    const current = (isDemoMode ? demoFruits : cloudFruits).find((f) => f.id === id);
    const priceChanged =
      updates && "price" in updates && Number(updates.price) !== Number(current?.price);
    if (isDemoMode) {
      setDemoFruits((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));
      if (priceChanged) bumpDemoPriceList();
      showToast("Demo Product Updated");
      return;
    }
    try {
      await updateProductRecord(user, isOwnerAccount, id, updates, { priceChanged });
      showToast("Updated!");
    } catch (err) {
      showToast("Error: " + err.message, "error");
    }
  }, [isDemoMode, user, isOwnerAccount, showToast, demoFruits, cloudFruits, bumpDemoPriceList]);

  const handleDeleteProduct = useCallback(async (id) => {
    if (isDemoMode) {
      setDemoFruits((prev) => prev.filter((f) => f.id !== id));
      bumpDemoPriceList();
      showToast("Demo Product Deleted");
      return;
    }
    try {
      await deleteProductRecord(user, isOwnerAccount, id);
      showToast("Deleted");
    } catch (err) {
      showToast("Error: " + err.message, "error");
    }
  }, [isDemoMode, user, isOwnerAccount, showToast, bumpDemoPriceList]);

  // --- Order History & Delivery Status ---
  const handleDeleteOrder = useCallback(async (orderId, rawDate, orderObj = null) => {
    if (isDemoMode) {
      setDemoOrders((prev) => prev.filter((o) => o.id !== orderId));
      showToast("Demo Order Deleted");
      return;
    }
    try {
      await deleteOrderRecord(user, isOwnerAccount, orderId, rawDate, orderObj);
      setPastDateOrders((prev) => prev.filter((o) => o.id !== orderId));
      showToast("Order Deleted");
    } catch (err) {
      showToast("Error: " + err.message, "error");
    }
  }, [isDemoMode, user, isOwnerAccount, showToast]);

  const handleToggleDeliveryStatus = useCallback(async (orderId, currentStatus, rawDate) => {
    const newStatus = currentStatus === "Delivered" ? "Pending" : "Delivered";
    posToggledStopsRef.current.set(orderId, Date.now() + 15000);
    const matchingSessions = visibleDeliverySessions.filter((s) =>
      (s.stops || []).some((st) => st.orderId === orderId && st.status !== newStatus)
    );

    if (matchingSessions.length > 0) {
      pendingSessionMirrorRef.current.set(orderId, {
        targetStatus: newStatus,
        expiresAt: Date.now() + 8000
      });
    }

    if (isDemoMode) {
      setDemoOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o)));
      await Promise.all(
        matchingSessions.map((s) => syncOrderStatusToSessionDoc(s.id, orderId, newStatus))
      );
      showToast("Status Updated");
      return;
    }
    try {
      await Promise.all([
        updateOrderStatus(user, isOwnerAccount, orderId, newStatus, rawDate),
        ...matchingSessions.map((s) => syncOrderStatusToSessionDoc(s.id, orderId, newStatus))
      ]);
      setPastDateOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o)));
      showToast("Status Updated");
    } catch (err) {
      pendingSessionMirrorRef.current.delete(orderId);
      showToast("Error: " + err.message, "error");
    }
  }, [isDemoMode, user, isOwnerAccount, showToast, visibleDeliverySessions]);

  const handleUpdateOrderDetails = useCallback(async (orderId, updates, rawDate) => {
    const trimmedName = String(updates?.customer_name || "").trim();
    if (!orderId || !trimmedName) {
      showToast("Customer name is required", "warning");
      return null;
    }

    const trimmedAddress = String(updates?.address || "").trim() || "Walk-in";
    const isDelivery = isDeliveryOrder({ address: trimmedAddress });
    const normalizedUpdates = {
      customer_name: trimmedName,
      address: trimmedAddress,
      delivery_notes: isDelivery ? String(updates?.delivery_notes || "").trim() : "",
      order_type: isDelivery ? "delivery" : "pos"
    };

    const matchingSessions = visibleDeliverySessions.filter((s) =>
      (s.stops || []).some((st) => st.orderId === orderId)
    );

    if (isDemoMode) {
      setDemoOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...normalizedUpdates } : o))
      );
      await Promise.all(
        matchingSessions.map((s) =>
          syncOrderDetailsToSessionDoc(s.id, orderId, normalizedUpdates)
        )
      );
      showToast("Order details updated");
      return normalizedUpdates;
    }

    try {
      await Promise.all([
        updateOrderDetails(user, isOwnerAccount, orderId, normalizedUpdates, rawDate),
        ...matchingSessions.map((s) =>
          syncOrderDetailsToSessionDoc(s.id, orderId, normalizedUpdates)
        )
      ]);
      setPastDateOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...normalizedUpdates } : o))
      );
      setRangeOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...normalizedUpdates } : o))
      );
      showToast("Order details updated");
      return normalizedUpdates;
    } catch (err) {
      showToast("Error: " + err.message, "error");
      return null;
    }
  }, [isDemoMode, user, isOwnerAccount, showToast, visibleDeliverySessions]);

  // --- Pre-Orders Management ---
  const handleSavePreOrder = useCallback(async (preOrderData, existingId = null) => {
    const trimmedAddress = String(preOrderData?.address || "").trim() || "Walk-in";
    const isDelivery = isDeliveryOrder({ address: trimmedAddress });
    const nowIso = new Date().toISOString();

    if (isDemoMode) {
      const normalizedItems = normalizePreOrderItems(preOrderData?.items || []);
      if (existingId) {
        setDemoPreOrders((prev) =>
          prev.map((po) =>
            po.id === existingId
              ? {
                  ...po,
                  customer_name: String(preOrderData.customer_name || "").trim() || "Customer",
                  address: trimmedAddress,
                  delivery_notes: isDelivery ? String(preOrderData.delivery_notes || "").trim() : "",
                  order_type: isDelivery ? "delivery" : "pos",
                  target_date: preOrderData.target_date || po.target_date || "",
                  items: normalizedItems,
                  updated_at: nowIso
                }
              : po
          )
        );
        showToast("Pre-order updated");
        return existingId;
      }
      const newId = `demo-po-${Date.now()}`;
      const newDoc = {
        id: newId,
        customer_name: String(preOrderData.customer_name || "").trim() || "Customer",
        address: trimmedAddress,
        delivery_notes: isDelivery ? String(preOrderData.delivery_notes || "").trim() : "",
        order_type: isDelivery ? "delivery" : "pos",
        target_date: preOrderData.target_date || "",
        items: normalizedItems,
        status: "pending",
        fulfilled_order_id: null,
        fulfilled_at: null,
        created_at: nowIso,
        updated_at: nowIso
      };
      setDemoPreOrders((prev) => [newDoc, ...prev]);
      showToast("Pre-order saved");
      return newId;
    }

    try {
      const savedId = await savePreOrderRecord(user, isOwnerAccount, preOrderData, existingId);
      showToast(existingId ? "Pre-order updated" : "Pre-order saved");
      return savedId;
    } catch (err) {
      showToast("Error saving pre-order: " + err.message, "error");
      return null;
    }
  }, [isDemoMode, user, isOwnerAccount, showToast]);

  const handleDeletePreOrder = useCallback(async (preOrderId) => {
    if (!preOrderId) return;
    if (isDemoMode) {
      setDemoPreOrders((prev) => prev.filter((po) => po.id !== preOrderId));
      showToast("Pre-order deleted");
      return;
    }
    try {
      await deletePreOrderRecord(user, isOwnerAccount, preOrderId);
      showToast("Pre-order deleted");
    } catch (err) {
      showToast("Error: " + err.message, "error");
    }
  }, [isDemoMode, user, isOwnerAccount, showToast]);

  const handleMarkPreOrderFulfilled = useCallback(async (preOrderId, fulfilledOrderId = null) => {
    if (!preOrderId) return;
    const nowIso = new Date().toISOString();
    if (isDemoMode) {
      setDemoPreOrders((prev) =>
        prev.map((po) =>
          po.id === preOrderId
            ? { ...po, status: "fulfilled", fulfilled_order_id: fulfilledOrderId, fulfilled_at: nowIso, updated_at: nowIso }
            : po
        )
      );
      return;
    }
    try {
      await markPreOrderFulfilled(user, isOwnerAccount, preOrderId, fulfilledOrderId);
    } catch (err) {
      console.warn("Mark pre-order fulfilled failed:", err?.message);
    }
  }, [isDemoMode, user, isOwnerAccount]);

  const handleReopenPreOrder = useCallback(async (preOrderId) => {
    if (!preOrderId) return;
    const nowIso = new Date().toISOString();
    if (isDemoMode) {
      setDemoPreOrders((prev) =>
        prev.map((po) =>
          po.id === preOrderId
            ? { ...po, status: "pending", fulfilled_order_id: null, fulfilled_at: null, updated_at: nowIso }
            : po
        )
      );
      return;
    }
    try {
      await reopenPreOrderRecord(user, isOwnerAccount, preOrderId);
    } catch (err) {
      console.warn("Reopen pre-order failed:", err?.message);
    }
  }, [isDemoMode, user, isOwnerAccount]);

  // --- Store Identity & Settings ---
  const updateStoreIdentity = useCallback(async (newName, newType) => {
    if (!isDemoMode && user) {
      const { settingsDocRef } = getStorePaths(user, isOwnerAccount);
      await setDoc(settingsDocRef, { store_name: newName, store_type: newType }, { merge: true });
    }
    setStoreIdentity(newName, newType);
  }, [isDemoMode, user, isOwnerAccount, setStoreIdentity]);

  const updateReceiptConfig = useCallback(async (newConfig) => {
    const updated = { ...DEFAULT_RECEIPT_CONFIG, ...newConfig };
    setReceiptConfig(updated);
    localStorage.setItem("elypos_receipt_config", JSON.stringify(updated));
    if (!isDemoMode && user) {
      const { settingsDocRef } = getStorePaths(user, isOwnerAccount);
      await setDoc(settingsDocRef, { receipt_config: updated }, { merge: true });
    }
    showToast("Receipt Template Saved!");
  }, [isDemoMode, user, isOwnerAccount, showToast]);

  const resetStoreStateOnLogout = useCallback(() => {
    setCloudFruits([]);
    setCloudOrders([]);
    setCloudPreOrders([]);
    setPastDateOrders([]);
    setRangeOrders([]);
    setActiveDeliverySessions([]);
    pendingSessionMirrorRef.current.clear();
    syncingStopOrderIdsRef.current.clear();
    setCustomStoreName("");
    localStorage.removeItem("elypos_store_name");
    setCustomStoreType("");
    localStorage.removeItem("elypos_store_type");
    setReceiptConfig(DEFAULT_RECEIPT_CONFIG);
    localStorage.removeItem("elypos_receipt_config");
  }, []);

  const pendingCount = (productsMeta.pendingCount || 0) + (ordersMeta.pendingCount || 0) + preOrdersMeta.pendingCount;

  const syncStatus = useMemo(() => {
    if (isDemoMode) {
      return { state: "demo", isOnline, pendingCount: 0, lastSyncedAt: null };
    }
    if (!isOnline) {
      return { state: "offline", isOnline: false, pendingCount, lastSyncedAt };
    }
    if (pendingCount > 0) {
      return { state: "syncing", isOnline: true, pendingCount, lastSyncedAt };
    }
    if (productsMeta.fromCache || ordersMeta.fromCache || preOrdersMeta.fromCache) {
      return { state: "cached", isOnline: true, pendingCount: 0, lastSyncedAt };
    }
    return { state: "synced", isOnline: true, pendingCount: 0, lastSyncedAt };
  }, [
    isDemoMode,
    isOnline,
    pendingCount,
    preOrdersMeta.fromCache,
    productsMeta.fromCache,
    ordersMeta.fromCache,
    lastSyncedAt
  ]);

  const value = useMemo(() => ({
    fruits,
    activeOrders,
    setActiveOrders,
    historyOrders,
    preOrders,
    pendingPreOrderCount,
    customerCount,
    setCustomerCount,
    storeName,
    storeType,
    priceList,
    setStoreIdentity,
    receiptConfig,
    showSetupWizard,
    setShowSetupWizard,
    filterDate,
    setFilterDate,
    dashboardRange,
    setDashboardRange,
    dashboardCustomDate,
    setDashboardCustomDate,
    dashAggregates,
    syncStatus,
    activeDeliverySessions: visibleDeliverySessions,
    handleAddProduct,
    handleUpdateProduct,
    handleDeleteProduct,
    handleDeleteOrder,
    handleUpdateOrderDetails,
    handleToggleDeliveryStatus,
    handleSavePreOrder,
    handleDeletePreOrder,
    handleMarkPreOrderFulfilled,
    handleReopenPreOrder,
    updateStoreIdentity,
    updateReceiptConfig,
    resetStoreStateOnLogout
  }), [
    fruits,
    activeOrders,
    setActiveOrders,
    historyOrders,
    preOrders,
    pendingPreOrderCount,
    customerCount,
    setCustomerCount,
    storeName,
    storeType,
    priceList,
    setStoreIdentity,
    receiptConfig,
    showSetupWizard,
    setShowSetupWizard,
    filterDate,
    setFilterDate,
    dashboardRange,
    setDashboardRange,
    dashboardCustomDate,
    setDashboardCustomDate,
    dashAggregates,
    syncStatus,
    visibleDeliverySessions,
    handleAddProduct,
    handleUpdateProduct,
    handleDeleteProduct,
    handleDeleteOrder,
    handleUpdateOrderDetails,
    handleToggleDeliveryStatus,
    handleSavePreOrder,
    handleDeletePreOrder,
    handleMarkPreOrderFulfilled,
    handleReopenPreOrder,
    updateStoreIdentity,
    updateReceiptConfig,
    resetStoreStateOnLogout
  ]);

  return (
    <StoreContext.Provider value={value}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within a StoreProvider");
  return ctx;
}
