/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useAuth } from "./AuthContext";
import { useRegisterWrites } from "../hooks/useRegisterWrites";
import { useStore } from "./StoreContext";
import { getLocalDateKey } from "../data/demoSeed";
import { createOrderAtomic, undoOrderAtomic } from "../services/orderService";
import { roundWeight, computeItemSubtotal, computeCartTotal, isWeightUnit } from "../utils/moneyUtils";

const CartContext = createContext(null);

const CART_PREFIX = "elypos_active_cart_v2:";

const generateId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return Math.random().toString(36).substring(2, 15);
};

function loadPersistedCart(storageKey) {
  try {
    const raw = storageKey && localStorage.getItem(storageKey);
    if (!raw) return { cart: [], customer: "", address: "", deliveryNotes: "", activePreOrder: null };
    const parsed = JSON.parse(raw);
    return {
      cart: Array.isArray(parsed.cart) ? parsed.cart : [],
      customer: typeof parsed.customer === "string" ? parsed.customer : "",
      address: typeof parsed.address === "string" ? parsed.address : "",
      deliveryNotes: typeof parsed.deliveryNotes === "string" ? parsed.deliveryNotes : "",
      activePreOrder: parsed.activePreOrder && parsed.activePreOrder.id ? parsed.activePreOrder : null
    };
  } catch {
    return { cart: [], customer: "", address: "", deliveryNotes: "", activePreOrder: null };
  }
}

export function CartProvider({ children, showToast }) {
  const { user, isDemoMode, isOwnerAccount } = useAuth();
  const {
    fruits,
    customerCount,
    setCustomerCount,
    setActiveOrders,
    handleMarkPreOrderFulfilled,
    handleReopenPreOrder
  } = useStore();

  // Initialize from localStorage so accidental iPad reloads never lose an active customer order
  // App remounts the store on identity changes. Never claim an unscoped legacy draft.
  const storageKey = isDemoMode ? CART_PREFIX + "demo" : user ? CART_PREFIX + "user:" + user.uid : null;
  const [initialDraft] = useState(() => loadPersistedCart(storageKey));
  const [cart, setCart] = useState(initialDraft.cart);
  const [customer, setCustomer] = useState(initialDraft.customer);
  const [address, setAddress] = useState(initialDraft.address);
  const [deliveryNotes, setDeliveryNotes] = useState(initialDraft.deliveryNotes);
  const [activePreOrder, setActivePreOrder] = useState(initialDraft.activePreOrder);

  // Weigh-in / quantity keypad modal state
  const [weighInProduct, setWeighInProduct] = useState(null);
  const [editingCartId, setEditingCartId] = useState(null);
  const [modalQtyStr, setModalQtyStr] = useState("");
  const writeLock = useRef(false);
  const { trackWrite, registerWrites, dismissWrite } = useRegisterWrites(user?.uid);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  // Post-checkout modals & rollback banner
  const [undoBanner, setUndoBanner] = useState(null);
  const undoTimerRef = useRef(null);
  const [completedReceiptModal, setCompletedReceiptModal] = useState(null);

  // Persist active cart draft to localStorage
  useEffect(() => {
    if (!storageKey) return;
    try {
      if (cart.length === 0 && !customer && !address && !deliveryNotes && !activePreOrder) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ cart, customer, address, deliveryNotes, activePreOrder })
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, cart, customer, address, deliveryNotes, activePreOrder]);

  const resetCartOnLogout = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setCart([]);
    setCustomer("");
    setAddress("");
    setDeliveryNotes("");
    setActivePreOrder(null);
    setWeighInProduct(null);
    setEditingCartId(null);
    setModalQtyStr("");
    setUndoBanner(null);
    setCompletedReceiptModal(null);
    try {
      if (storageKey) localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
  }, [storageKey]);

  // Clean up undo timer on unmount
  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const openWeighInModal = useCallback((product) => {
    setEditingCartId(null);
    setWeighInProduct(product);
    setModalQtyStr("");
  }, []);

  const openEditCartItemModal = useCallback((cartItem) => {
    if (!cartItem) return;
    setEditingCartId(cartItem.cartId);
    setWeighInProduct({
      id: cartItem.productId || cartItem.cartId,
      name: cartItem.name,
      price: cartItem.price,
      unit: cartItem.unit,
      category: cartItem.needs_weighing ? "Weigh Pre-Order Item" : "Update Item",
      special_flag: cartItem.special_flag || "",
      requested_qty: cartItem.requested_qty,
      needs_weighing: Boolean(cartItem.needs_weighing)
    });
    setModalQtyStr(cartItem.quantity > 0 ? String(cartItem.quantity) : "");
  }, []);

  const closeWeighInModal = useCallback(() => {
    setWeighInProduct(null);
    setEditingCartId(null);
  }, []);

  const addToCart = useCallback((product, rawQty) => {
    const roundedQty = roundWeight(rawQty);
    if (!roundedQty || roundedQty <= 0) {
      showToast("Enter weight or quantity");
      return;
    }

    setCart((prev) => {
      // Case 1: Editing an existing cart line item directly
      if (editingCartId) {
        return prev.map((c) =>
          c.cartId === editingCartId
            ? {
                ...c,
                quantity: roundedQty,
                subtotal: computeItemSubtotal(c.price, roundedQty),
                needs_weighing: false
              }
            : c
        );
      }

      // Case 2: Product already exists in cart -> merge quantity cleanly
      const existingIndex = prev.findIndex(
        (c) => (product.id && c.productId === product.id) || c.name === product.name
      );

      if (existingIndex !== -1) {
        const existing = prev[existingIndex];
        const mergedQty = roundWeight(existing.quantity + roundedQty);
        const updatedItem = {
          ...existing,
          price: product.price,
          unit: product.unit,
          special_flag: product.special_flag || existing.special_flag || "",
          quantity: mergedQty,
          subtotal: computeItemSubtotal(product.price, mergedQty),
          needs_weighing: false
        };
        const next = [...prev];
        next[existingIndex] = updatedItem;
        return next;
      }

      // Case 3: New line item
      const newItem = {
        cartId: generateId(),
        productId: product.id || null,
        name: product.name,
        price: product.price,
        quantity: roundedQty,
        unit: product.unit,
        subtotal: computeItemSubtotal(product.price, roundedQty),
        special_flag: product.special_flag || "",
        needs_weighing: false
      };
      return [...prev, newItem];
    });

    showToast(
      editingCartId
        ? `Updated ${product.name} to ${roundedQty} ${product.unit}`
        : `Added ${roundedQty} ${product.unit} ${product.name}`
    );
  }, [editingCartId, showToast]);

  const handleConfirmWeighIn = useCallback(() => {
    if (!weighInProduct) return;
    const parsed = parseFloat(modalQtyStr);
    if (!parsed || parsed <= 0) {
      showToast("Please enter a valid quantity or weight");
      return;
    }
    addToCart(weighInProduct, parsed);
    closeWeighInModal();
  }, [weighInProduct, modalQtyStr, addToCart, closeWeighInModal, showToast]);

  const stepCartItemQty = useCallback((cartId, delta) => {
    setCart((prev) => {
      const target = prev.find((c) => c.cartId === cartId);
      if (!target) return prev;
      const nextQty = roundWeight(target.quantity + delta);
      if (nextQty <= 0) {
        return prev.filter((c) => c.cartId !== cartId);
      }
      return prev.map((c) =>
        c.cartId === cartId
          ? {
              ...c,
              quantity: nextQty,
              subtotal: computeItemSubtotal(c.price, nextQty),
              needs_weighing: false
            }
          : c
      );
    });
  }, []);

  const handleRemoveCartItem = useCallback((cartId) => {
    setCart((prev) => {
      const target = prev.find((c) => c.cartId === cartId);
      if (target && showToast) {
        showToast(`Removed ${target.name} from cart`);
      }
      return prev.filter((c) => c.cartId !== cartId);
    });
  }, [showToast]);

  const handleClearCart = useCallback(() => {
    if (cart.length === 0 && !activePreOrder) return;
    setCart([]);
    setCustomer("");
    setAddress("");
    setDeliveryNotes("");
    setActivePreOrder(null);
    showToast("Cart cleared");
  }, [cart.length, activePreOrder, showToast]);

  const loadPreOrderIntoCart = useCallback((preOrder) => {
    if (!preOrder) return;
    const catalogList = Array.isArray(fruits) ? fruits : [];
    const byId = new Map();
    const byName = new Map();
    catalogList.forEach((f) => {
      if (f.id) byId.set(f.id, f);
      if (f.name) byName.set(String(f.name).trim().toLowerCase(), f);
    });

    const mappedItems = (Array.isArray(preOrder.items) ? preOrder.items : []).map((it) => {
      const matched =
        (it.productId && byId.get(it.productId)) ||
        byName.get(String(it.name || "").trim().toLowerCase()) ||
        null;
      const livePrice = matched ? Number(matched.price) || 0 : 0;
      const unit = matched?.unit || it.unit || "kg";
      const requestedQty = roundWeight(
        it.requested_qty !== undefined ? it.requested_qty : it.quantity
      );
      const isWeight = isWeightUnit(unit);
      const needsWeighing = isWeight || requestedQty <= 0;

      return {
        cartId: generateId(),
        productId: matched?.id || it.productId || null,
        name: matched?.name || it.name,
        price: livePrice,
        quantity: requestedQty,
        requested_qty: requestedQty,
        unit,
        subtotal: computeItemSubtotal(livePrice, requestedQty),
        special_flag: matched?.special_flag || it.special_flag || "",
        needs_weighing: needsWeighing,
        missing_catalog_price: !matched || livePrice <= 0
      };
    });

    const rawAddr = String(preOrder.address || "").trim();
    const isWalkInDefault =
      !rawAddr ||
      rawAddr.toLowerCase() === "walk-in" ||
      rawAddr.toLowerCase() === "walk in" ||
      rawAddr.toLowerCase() === "in-store";

    setCart(mappedItems);
    setCustomer(preOrder.customer_name || "");
    setAddress(isWalkInDefault ? "" : rawAddr);
    setDeliveryNotes(preOrder.delivery_notes || "");
    setActivePreOrder({
      id: preOrder.id,
      customer_name: preOrder.customer_name || "Customer",
      target_date: preOrder.target_date || ""
    });
    showToast(`Loaded pre-order for ${preOrder.customer_name || "Customer"}`);
  }, [fruits, showToast]);

  const detachActivePreOrder = useCallback(() => {
    setActivePreOrder(null);
    showToast("Pre-order unlinked from cart");
  }, [showToast]);

  const dismissUndoBanner = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoBanner(null);
  }, []);

  // --- Atomic Checkout & Rollback ---
  const completeOrder = useCallback(async () => {
    if (writeLock.current || isCheckingOut) return;
    if (cart.length === 0) {
      showToast("Cart is empty!");
      return;
    }

    const firstUnweighed = cart.find(
      (item) => item.needs_weighing || !(Number(item.quantity) > 0)
    );
    if (firstUnweighed) {
      showToast(`Weigh "${firstUnweighed.name}" on the scale first`);
      return;
    }

    const now = new Date();
    const rawDate = getLocalDateKey(now);
    const trimmedAddress = address.trim() || "Walk-in";
    const isDelivery = Boolean(
      trimmedAddress.toLowerCase() !== "walk-in" &&
      trimmedAddress.toLowerCase() !== "walk in" &&
      trimmedAddress.toLowerCase() !== "in-store"
    );

    const sanitizedItems = cart.map((item) => ({
      cartId: item.cartId,
      productId: item.productId || null,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      unit: item.unit,
      subtotal: item.subtotal,
      special_flag: item.special_flag || ""
    }));

    const newOrder = {
      customer_name: customer.trim() || `Customer #${customerCount}`,
      address: trimmedAddress,
      delivery_notes: isDelivery ? deliveryNotes.trim() : "",
      status: "Pending",
      items: sanitizedItems,
      total: computeCartTotal(sanitizedItems),
      created_at: now.toISOString(),
      raw_date: rawDate,
      display_date: now.toLocaleDateString(),
      time: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      order_type: isDelivery ? "delivery" : "pos",
      ...(activePreOrder?.id ? { pre_order_id: activePreOrder.id } : {})
    };

    const cartSnapshot = [...cart];
    const customerSnapshot = customer;
    const addressSnapshot = address;
    const deliveryNotesSnapshot = deliveryNotes;
    const preOrderSnapshot = activePreOrder ? { ...activePreOrder } : null;

    writeLock.current = true;
    setIsCheckingOut(true);
    let queued = false;
    try {
      let createdId = "";
      if (isDemoMode) {
        createdId = `demo-order-${Date.now()}`;
        const demoOrd = { id: createdId, ...newOrder };
        setActiveOrders((prev) => [demoOrd, ...prev]);
        setCustomerCount((prev) => prev + 1);
        setCart([]);
        setCustomer("");
        setAddress("");
        setDeliveryNotes("");
        setActivePreOrder(null);
        setCompletedReceiptModal(demoOrd);
      } else {
        createdId = await createOrderAtomic(user, isOwnerAccount, newOrder, (commit, id) => {
          queued = true;
          trackWrite(commit, id, "Sale", newOrder.total, {
            items: cartSnapshot, customer, address, deliveryNotes, preOrder: preOrderSnapshot
          });
          commit.catch(() => {
            setCompletedReceiptModal((receipt) => receipt?.id === id ? null : receipt);
            setUndoBanner((banner) => banner?.id === id ? null : banner);
          });
        });
        setCart([]);
        setCustomer("");
        setAddress("");
        setDeliveryNotes("");
        setActivePreOrder(null);
        setCompletedReceiptModal({ id: createdId, ...newOrder });
      }

      if (isDemoMode && preOrderSnapshot?.id) {
        await handleMarkPreOrderFulfilled(preOrderSnapshot.id, createdId);
      }

      clearTimeout(undoTimerRef.current);
      setUndoBanner({
        id: createdId,
        customerName: newOrder.customer_name,
        total: newOrder.total,
        raw_date: rawDate,
        items: cartSnapshot,
        customer: customerSnapshot,
        address: addressSnapshot,
        deliveryNotes: deliveryNotesSnapshot,
        preOrder: preOrderSnapshot
      });

      // Auto-dismiss Undo Banner after 15 seconds (Fixes Bug 7)
      undoTimerRef.current = setTimeout(() => {
        setUndoBanner(null);
        undoTimerRef.current = null;
      }, 15000);

      if (queued) {
        showToast("Sale queued. Check sync before leaving.");
      } else {
        showToast("Transaction Saved!");
      }
    } catch (orderError) {
      showToast("Error: " + orderError.message);
    } finally {
      writeLock.current = false;
      setIsCheckingOut(false);
    }
  }, [
    isCheckingOut,
    trackWrite,
    cart,
    address,
    deliveryNotes,
    customer,
    customerCount,
    activePreOrder,
    isDemoMode,
    user,
    isOwnerAccount,
    setActiveOrders,
    setCustomerCount,
    handleMarkPreOrderFulfilled,
    showToast
  ]);

  const restoreFailedSale = useCallback((issue) => {
    if (issue.status !== "failed" || !issue.draft || writeLock.current) return;
    if (cart.length || customer || address || deliveryNotes || activePreOrder) {
      showToast("Finish the current cart before restoring a failed sale.");
      return;
    }
    setCart(issue.draft.items);
    setCustomer(issue.draft.customer);
    setAddress(issue.draft.address);
    setDeliveryNotes(issue.draft.deliveryNotes);
    setActivePreOrder(issue.draft.preOrder);
    dismissWrite(issue.key);
    showToast("Cart restored. Check order history before checking out again.");
  }, [cart, customer, address, deliveryNotes, activePreOrder, dismissWrite, showToast]);

  const handleUndoOrder = useCallback(async (orderId) => {
    const snapshot = undoBanner;
    if (!snapshot || snapshot.id !== orderId || writeLock.current) return;
    if (cart.length || customer || address || deliveryNotes || activePreOrder) {
      showToast("Clear the new cart before restoring the previous sale.");
      return;
    }
    writeLock.current = true;
    setIsCheckingOut(true);
    let queued = false;
    try {
      if (isDemoMode) {
        setActiveOrders((prev) => prev.filter((o) => o.id !== orderId));
        setCustomerCount((prev) => Math.max(1, prev - 1));
      } else {
        await undoOrderAtomic(user, isOwnerAccount, orderId, snapshot, (commit, id) => {
          queued = true;
          trackWrite(commit, id, "Undo", snapshot.total);
        });
      }

      dismissUndoBanner();
      setCompletedReceiptModal(null);
      if (isDemoMode && snapshot?.preOrder?.id) {
        await handleReopenPreOrder(snapshot.preOrder.id);
      }

      if (snapshot && snapshot.items) {
        setCart(snapshot.items);
        setCustomer(snapshot.customer || "");
        setAddress(snapshot.address || "");
        setDeliveryNotes(snapshot.deliveryNotes || "");
        setActivePreOrder(snapshot.preOrder || null);
      }
      if (queued) {
        showToast("Undo queued. Check sync before leaving.");
      } else {
        showToast("Order Undone · Cart Restored");
      }
    } catch (err) {
      showToast("Failed to undo order: " + err.message);
    } finally {
      writeLock.current = false;
      setIsCheckingOut(false);
    }
  }, [
    cart, customer, address, deliveryNotes, activePreOrder, trackWrite,
    undoBanner,
    dismissUndoBanner,
    isDemoMode,
    user,
    isOwnerAccount,
    setActiveOrders,
    setCustomerCount,
    handleReopenPreOrder,
    showToast
  ]);

  const value = useMemo(() => ({
    cart,
    customer,
    setCustomer,
    address,
    setAddress,
    deliveryNotes,
    setDeliveryNotes,
    activePreOrder,
    weighInProduct,
    editingCartId,
    modalQtyStr,
    setModalQtyStr,
    isCheckingOut,
    registerWrites,
    dismissWrite,
    restoreFailedSale,
    undoBanner,
    dismissUndoBanner,
    completedReceiptModal,
    setCompletedReceiptModal,
    openWeighInModal,
    openEditCartItemModal,
    closeWeighInModal,
    handleConfirmWeighIn,
    stepCartItemQty,
    handleRemoveCartItem,
    handleClearCart,
    loadPreOrderIntoCart,
    detachActivePreOrder,
    completeOrder,
    handleUndoOrder,
    resetCartOnLogout
  }), [
    cart,
    customer,
    address,
    deliveryNotes,
    activePreOrder,
    weighInProduct,
    editingCartId,
    modalQtyStr,
    isCheckingOut,
    registerWrites,
    dismissWrite,
    restoreFailedSale,
    undoBanner,
    dismissUndoBanner,
    completedReceiptModal,
    openWeighInModal,
    openEditCartItemModal,
    closeWeighInModal,
    handleConfirmWeighIn,
    stepCartItemQty,
    handleRemoveCartItem,
    handleClearCart,
    loadPreOrderIntoCart,
    detachActivePreOrder,
    completeOrder,
    handleUndoOrder,
    resetCartOnLogout
  ]);

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within a CartProvider");
  return ctx;
}
