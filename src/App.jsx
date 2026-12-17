import "./App.css";
import React, { useState, useEffect, Suspense, lazy, useCallback, startTransition, Activity } from "react";
import { setDoc } from "firebase/firestore";
import { ArrowCounterClockwise, X, CheckCircle, WarningCircle, XCircle } from "@phosphor-icons/react";

import { useAuth } from "./context/AuthContext";
import { StoreProvider, useStore } from "./context/StoreContext";
import { CartProvider, useCart } from "./context/CartContext";
import { useToast } from "./hooks/useToast";
import { auth } from "./firebaseClient";
import { sendEmailVerification } from "firebase/auth";
import { getStorePaths } from "./services/dbPaths";
import { captureElementToPng } from "./utils/exportImage";
import { runSectionTour, runFullSiteTour } from "./services/tourService";

// Core POS Register Shell (Eagerly loaded for instant counter responsiveness)
import PosSidebar from "./components/navigation/PosSidebar";
import PosHeader from "./components/navigation/PosHeader";
import ProductCatalog from "./components/pos/ProductCatalog";
import CartSidebar from "./components/pos/CartSidebar";
import WeightKeypadModal from "./components/pos/WeightKeypadModal";
import InstantReceiptModal from "./components/modals/InstantReceiptModal";
import useExitPresence, { useWorkspaceInputMode } from "./hooks/useExitPresence";
import ConfirmModal from "./components/shared/ConfirmModal";
import DeliveryAlerts from "./components/manifest/DeliveryAlerts";

// Lazy-loaded Secondary Views (Code-split to reduce initial bundle size)
const LandingPage = lazy(() => import("./components/LandingPage"));
const AuthPage = lazy(() => import("./components/AuthPage"));
const SetupWizard = lazy(() => import("./components/SetupWizard"));
// Register tabs: loaded on demand, then preloaded in the background once the
// app is idle so the first visit to each tab doesn't wait on a download.
const TAB_LOADERS = [
  () => import("./components/SettingsPage"),
  () => import("./components/dashboard/AnalyticsDashboard"),
  () => import("./components/inventory/InventoryManagement"),
  () => import("./components/history/OrderHistoryView"),
  () => import("./components/manifest/DeliveryManifestView"),
  () => import("./components/preorders/PreOrdersView")
];
const [SettingsPage, AnalyticsDashboard, InventoryManagement, OrderHistoryView, DeliveryManifestView, PreOrdersView] =
  TAB_LOADERS.map((load) => lazy(load));
function preloadTabs() {
  const run = () => TAB_LOADERS.forEach((load) => load().catch(() => {}));
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 3000 });
  else window.setTimeout(run, 1500);
}
const RiderManifestView = lazy(() => import("./components/manifest/RiderManifestView"));

function parseDeliverySessionHash(hash = "") {
  const match = /^#\/?delivery\/([\w-]+)(?:\/([\w-]+))?$/.exec(hash);
  return match ? { sessionId: match[1], orderId: match[2] } : null;
}

function parseDeliveryProgressHash(hash) {
  const match = /^#delivery-progress\/([\w-]+)(?:\/([\w-]+))?$/.exec(hash);
  return match ? { sessionId: match[1], orderId: match[2] } : null;
}

function ViewFallback() {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, minHeight: "240px", color: "var(--text-subtle, #64748b)", fontSize: "14px" }}>
      Loading view…
    </div>
  );
}

/**
 * Keeps a tab built while it's hidden, so switching back only reveals it instead of
 * rebuilding it (the delay the cashier felt on iPad). React renders hidden tabs at
 * low priority and pauses their effects until they're shown again.
 */
function TabPanel({ active, children }) {
  return (
    <Activity mode={active ? "visible" : "hidden"}>
      <Suspense fallback={<ViewFallback />}>{children}</Suspense>
    </Activity>
  );
}

function PosTerminalShell({ toast, showToast }) {
  useWorkspaceInputMode();
  const [visibleToast, toastMotion] = useExitPresence(toast || null, 100);
  const { user, isDemoMode, isOwnerAccount, loading: authLoading, enterDemoMode, logoutUser } = useAuth();

  const {
    fruits,
    activeOrders,
    historyOrders,
    preOrders,
    pendingPreOrderCount,
    storeName,
    storeType,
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
    activeDeliverySessions,
    handleAddProduct,
    handleUpdateProduct,
    priceList,
    handleDeleteProduct,
    handleDeleteOrder,
    handleUpdateOrderDetails,
    handleToggleDeliveryStatus,
    handleSavePreOrder,
    handleDeletePreOrder,
    handleReopenPreOrder,
    updateStoreIdentity,
    updateReceiptConfig,
    resetStoreStateOnLogout
  } = useStore();

  const {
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
  } = useCart();

  // Top-level screen routing: 'landing' | 'auth' | 'app'
  const [screen, setScreen] = useState(() => {
    const hasAuth = Boolean(auth.currentUser || localStorage.getItem("elypos_is_demo") === "true");
    if (parseDeliveryProgressHash(window.location.hash)) return hasAuth ? "app" : "auth";
    if (window.location.hash === "#app") return hasAuth ? "app" : "landing";
    if (window.location.hash === "#auth" || window.location.hash === "#login") return hasAuth ? "app" : "auth";
    return "landing";
  });

  const [visibleUndo, undoMotion] = useExitPresence(undoBanner, 100);

  // Active terminal view: 'dashboard' | 'pos' | 'preorders' | 'inventory' | 'orders' | 'delivery' | 'settings'
  const [deliveryTarget, setDeliveryTarget] = useState(() => parseDeliveryProgressHash(window.location.hash));
  const [view, setView] = useState(() => deliveryTarget ? "delivery" : "dashboard");
  const navigateView = useCallback((nextView) => {
    if (parseDeliveryProgressHash(window.location.hash)) window.history.replaceState(null, "", "#app");
    setDeliveryTarget(null);
    // A transition keeps the current tab on screen until the next one is
    // ready, instead of flashing "Loading view…", and keeps taps responsive.
    startTransition(() => setView(nextView));
  }, []);

  useEffect(preloadTabs, []);

  // POS Register local search/category filter
  const [posSearchTerm, setPosSearchTerm] = useState("");
  const [posSelectedCategory, setPosSelectedCategory] = useState("All");
  const [pendingPreOrderToLoad, setPendingPreOrderToLoad] = useState(null);

  const handleRequestOpenPreOrderInPos = useCallback((preOrder) => {
    if (!preOrder) return;
    if (cart.length > 0) {
      setPendingPreOrderToLoad(preOrder);
      return;
    }
    loadPreOrderIntoCart(preOrder);
    setView("pos");
  }, [cart.length, loadPreOrderIntoCart]);

  const handleConfirmLoadPreOrder = useCallback(() => {
    if (!pendingPreOrderToLoad) return;
    const target = pendingPreOrderToLoad;
    setPendingPreOrderToLoad(null);
    loadPreOrderIntoCart(target);
    setView("pos");
  }, [pendingPreOrderToLoad, loadPreOrderIntoCart]);

  const handleNavigateToInventory = useCallback(() => {
    setView("inventory");
  }, []);

  const handleClearPosFilters = useCallback(() => {
    setPosSearchTerm("");
    setPosSelectedCategory("All");
  }, []);

  const handleUpdateOrder = useCallback(async (orderId, updates, rawDate) => {
    const normalized = await handleUpdateOrderDetails(orderId, updates, rawDate);
    if (normalized) {
      setCompletedReceiptModal((prev) =>
        prev && prev.id === orderId ? { ...prev, ...normalized } : prev
      );
    }
    return normalized;
  }, [handleUpdateOrderDetails, setCompletedReceiptModal]);

  // Keep screen state synchronized with window hash
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      const isAuthenticated = Boolean(user || auth.currentUser || isDemoMode);
      const target = parseDeliveryProgressHash(hash);
      if (target) {
        setDeliveryTarget(target);
        setView("delivery");
        setScreen(isAuthenticated ? "app" : "auth");
      } else if (hash === "#app") {
        if (isAuthenticated) setScreen("app");
        else {
          window.location.hash = "#auth";
          setScreen("auth");
        }
      } else if (hash === "#auth" || hash === "#login") {
        if (isAuthenticated) {
          window.location.hash = "#app";
          setScreen("app");
        } else {
          setScreen("auth");
        }
      } else if (hash === "#landing" || hash === "") {
        setScreen("landing");
      }
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [user, isDemoMode]);

  // Derive active screen without cascading setState inside useEffect
  const isAuthenticated = Boolean(user || auth.currentUser || isDemoMode);
  const activeScreen = (() => {
    if (!authLoading && screen === "app" && !isAuthenticated) return "landing";
    if (!authLoading && isAuthenticated && (screen === "auth" || (screen === "landing" && window.location.hash !== "#landing"))) {
      return "app";
    }
    return screen;
  })();

  // Synchronize browser hash with derived screen
  useEffect(() => {
    if (authLoading) return;
    if (activeScreen === "landing" && window.location.hash === "#app") {
      window.location.hash = "#landing";
    } else if (activeScreen === "app" && window.location.hash !== "#app"
      && !parseDeliveryProgressHash(window.location.hash)) {
      window.location.hash = "#app";
    }
  }, [authLoading, activeScreen]);

  // Lock outer document scroll on iPad/mobile Safari when POS terminal is active
  // so dragging the sidebar or an empty cart never scrolls the whole viewport.
  useEffect(() => {
    const isApp = !authLoading && activeScreen === "app";
    document.documentElement.classList.toggle("pos-terminal-active", isApp);
    document.body.classList.toggle("pos-terminal-active", isApp);
    return () => {
      document.documentElement.classList.remove("pos-terminal-active");
      document.body.classList.remove("pos-terminal-active");
    };
  }, [authLoading, activeScreen]);

  // Tour handlers
  const handleStartTour = useCallback((targetView = null) => {
    runSectionTour({
      currentView: view,
      targetView,
      setView,
      showToast
    });
  }, [view, showToast]);

  const handleStartFullTour = useCallback(() => {
    runFullSiteTour({ setView });
  }, []);

  // Sign out / exit demo handler
  const handleSignOut = useCallback(async () => {
    await logoutUser();
    resetStoreStateOnLogout();
    resetCartOnLogout();
    setView("dashboard");
    setScreen("landing");
    window.location.hash = "#landing";
  }, [logoutUser, resetStoreStateOnLogout, resetCartOnLogout]);

  // Image Exports (Delivery Manifest)
  const captureManifest = useCallback(async () => {
    await captureElementToPng(
      "manifest-area-capture",
      `Delivery_List_${filterDate}.png`,
      {
        onSuccess: (msg) => showToast(msg || "Manifest Saved"),
        onError: (err) => showToast("Save failed: " + err, "error")
      }
    );
  }, [filterDate, showToast]);

  // Stable handlers for the memoized tabs (inline arrows would re-render them).
  const handleDashboardCustomDate = useCallback((val) => {
    setDashboardCustomDate(val);
    setFilterDate(val);
  }, [setDashboardCustomDate, setFilterDate]);
  const goToPos = useCallback(() => setView("pos"), []);
  const goToOrders = useCallback(() => setView("orders"), []);
  const handleRerunWizard = useCallback(() => setShowSetupWizard(true), [setShowSetupWizard]);
  const handleReloadApp = useCallback(() => {
    if (window.confirm("Reload the POS? Active cart items are saved and will be restored.")) {
      window.location.reload();
    }
  }, []);

  if (authLoading) {
    return (
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        height: "100vh", background: "var(--bg, #0f172a)", flexDirection: "column", gap: "16px"
      }}>
        <div style={{
          width: 48, height: 48, border: "4px solid rgba(255,255,255,0.1)",
          borderTop: "4px solid #6366f1", borderRadius: "50%",
          animation: "spin 0.8s linear infinite"
        }} />
        <p style={{ color: "rgba(255,255,255,0.5)", fontFamily: "inherit", fontSize: "14px", margin: 0 }}>
          Loading ELY.pos…
        </p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (activeScreen === "landing") {
    return (
      <Suspense fallback={<ViewFallback />}>
        <LandingPage
          onOpenAuth={() => {
            if (user || auth.currentUser || isDemoMode) {
              setScreen("app");
              window.location.hash = "#app";
            } else {
              setScreen("auth");
              window.location.hash = "#auth";
            }
          }}
          onLaunchDemo={(options = {}) => { const withTour = typeof options === "boolean" ? options : Boolean(options?.withTour); const initialView = typeof options === "object" && options?.view ? options.view : "pos"; enterDemoMode(); setView(initialView);
            setScreen("app");
            window.location.hash = "#app";
            if (withTour) setTimeout(() => handleStartFullTour(), 350);
          }}
        />
      </Suspense>
    );
  }

  if (activeScreen === "auth") {
    return (
      <Suspense fallback={<ViewFallback />}>
        <AuthPage
          onSuccessLogin={() => {
            setScreen("app");
            window.location.hash = "#app";
          }}
          onBackToLanding={() => {
            setScreen("landing");
            window.location.hash = "#landing";
          }}
        />
      </Suspense>
    );
  }

  const issue = registerWrites.find((row) => row.status !== "pending");
  const waiting = registerWrites.filter((row) => row.status === "pending").length;
  const receiptWrite = registerWrites.find((row) => row.id === completedReceiptModal?.id);
  const undoFailed = registerWrites.some((row) => row.id === visibleUndo?.id && row.status === "failed");
  return (
    <>
    {isCheckingOut && <div className="register-busy" role="status">Saving transaction…</div>}
    <div inert={isCheckingOut} className={`pos-layout${view !== "pos" ? " no-cart" : ""}`}>
      <PosSidebar
        storeName={storeName}
        view={view}
        setView={navigateView}
        syncStatus={issue ? { state: "review" } : waiting && syncStatus.isOnline
          ? { ...syncStatus, state: "syncing", pendingCount: Math.max(waiting, syncStatus.pendingCount) }
          : syncStatus}
        pendingPreOrderCount={pendingPreOrderCount}
        showToast={showToast}
      />

      <main className="main-viewport workspace-panels">
        {issue ? (
          <div role="alert" className="register-notice">
            <span>{issue.action} {issue.status === "failed" ? "failed to sync" : "needs review"} · ₱{Number(issue.total).toFixed(2)} · {issue.id}
              <br />Check order history before retrying.</span>
            {issue.draft && <button type="button" onClick={() => {
              restoreFailedSale(issue);
              navigateView("pos");
            }}>Restore cart</button>}
            <button type="button" onClick={() => dismissWrite(issue.key)}>Reviewed</button>
          </div>
        ) : waiting > 0 && (
          <div role="status" className="register-notice">{waiting} pending · Keep this tab open until synced.</div>
        )}
        <PosHeader
          view={view}
          storeName={storeName}
          isDemoMode={isDemoMode}
          onExitDemo={handleSignOut}
          onStartTour={handleStartTour}
          deliveryAlerts={<DeliveryAlerts key={isDemoMode ? "demo" : user?.uid} user={user} demo={isDemoMode} />}
          fruits={fruits}
          posSearchTerm={posSearchTerm}
          setPosSearchTerm={setPosSearchTerm}
          posSelectedCategory={posSelectedCategory}
          setPosSelectedCategory={setPosSelectedCategory}
        />

        <TabPanel active={view === "pos"}>
          <ProductCatalog
            fruits={fruits}
            cart={cart}
            posSelectedCategory={posSelectedCategory}
            posSearchTerm={posSearchTerm}
            onSelectProduct={openWeighInModal}
            onNavigateToInventory={handleNavigateToInventory}
            onClearFilters={handleClearPosFilters}
          />
        </TabPanel>

        <TabPanel active={view === "dashboard"}>
          <AnalyticsDashboard
            dashboardRange={dashboardRange}
            setDashboardRange={setDashboardRange}
            dashboardCustomDate={dashboardCustomDate}
            setDashboardCustomDate={handleDashboardCustomDate}
            aggregates={dashAggregates}
            storeName={storeName}
            isDemoMode={isDemoMode}
            showToast={showToast}
            onNavigateToPos={goToPos}
            onNavigateToOrders={goToOrders}
          />
        </TabPanel>

        <TabPanel active={view === "preorders"}>
          <PreOrdersView
            preOrders={preOrders}
            fruits={fruits}
            onSavePreOrder={handleSavePreOrder}
            onDeletePreOrder={handleDeletePreOrder}
            onReopenPreOrder={handleReopenPreOrder}
            onOpenInPos={handleRequestOpenPreOrderInPos}
            showToast={showToast}
          />
        </TabPanel>

        <TabPanel active={view === "inventory"}>
          <InventoryManagement
            fruits={fruits}
            onAddProduct={handleAddProduct}
            onUpdateProduct={handleUpdateProduct}
            priceList={priceList}
            onDeleteProduct={handleDeleteProduct}
          />
        </TabPanel>

        <TabPanel active={view === "orders"}>
          <OrderHistoryView
            orders={historyOrders}
            allOrders={activeOrders}
            filterDate={filterDate}
            setFilterDate={setFilterDate}
            storeName={storeName}
            isDemoMode={isDemoMode}
            onSelectOrder={setCompletedReceiptModal}
            onUpdateOrder={handleUpdateOrder}
            onDeleteOrder={handleDeleteOrder}
            showToast={showToast}
          />
        </TabPanel>

        <TabPanel active={view === "delivery"}>
          <DeliveryManifestView
            orders={historyOrders}
            filterDate={filterDate}
            setFilterDate={setFilterDate}
            storeName={storeName}
            user={user}
            isDemoMode={isDemoMode}
            activeDeliverySessions={activeDeliverySessions}
            deliveryTarget={deliveryTarget}
            showToast={showToast}
            onToggleStatus={handleToggleDeliveryStatus}
            onCaptureManifest={captureManifest}
          />
        </TabPanel>

        <TabPanel active={view === "settings"}>
          <SettingsPage
            storeName={storeName}
            storeType={storeType}
            onUpdateStoreIdentity={updateStoreIdentity}
            receiptConfig={receiptConfig}
            onUpdateReceiptConfig={updateReceiptConfig}
            isDemoMode={isDemoMode}
            user={user}
            onRerunWizard={handleRerunWizard}
            onStartFullTour={handleStartFullTour}
            onReload={handleReloadApp}
            onSignOut={handleSignOut}
          />
        </TabPanel>
      </main>

      {/* POS Cart Sidebar */}
      <TabPanel active={view === "pos"}>
        <CartSidebar
          cart={cart}
          customer={customer}
          setCustomer={setCustomer}
          address={address}
          setAddress={setAddress}
          deliveryNotes={deliveryNotes}
          setDeliveryNotes={setDeliveryNotes}
          activePreOrder={activePreOrder}
          onDetachPreOrder={detachActivePreOrder}
          receiptConfig={receiptConfig}
          onEditItem={openEditCartItemModal}
          onStepItemQty={stepCartItemQty}
          onRemoveItem={handleRemoveCartItem}
          onClearCart={handleClearCart}
          onCheckout={completeOrder}
          isCheckingOut={isCheckingOut}
        />
      </TabPanel>

      {/* Pre-Order Cart Overwrite Guard */}
      <ConfirmModal
        isOpen={Boolean(pendingPreOrderToLoad)}
        title="Replace Current Cart?"
        message={
          pendingPreOrderToLoad
            ? `Your POS cart currently has ${cart.length} ${
                cart.length === 1 ? "item" : "items"
              }. Replace it with the pre-order for "${
                pendingPreOrderToLoad.customer_name || "Customer"
              }"?`
            : ""
        }
        confirmLabel="Load Pre-Order"
        cancelLabel="Keep Current Cart"
        variant="primary"
        onConfirm={handleConfirmLoadPreOrder}
        onCancel={() => setPendingPreOrderToLoad(null)}
      />

      {/* Scale Weigh-In / Quantity Keypad Modal */}
      <WeightKeypadModal
        product={weighInProduct}
        qtyStr={modalQtyStr}
        setQtyStr={setModalQtyStr}
        isEditingCartItem={Boolean(editingCartId)}
        onClose={closeWeighInModal}
        onConfirm={handleConfirmWeighIn}
      />

      {/* Rollback Undo Banner */}
      {visibleUndo && !undoFailed && !completedReceiptModal && !weighInProduct && view === "pos" && (
        <div className="checkout-undo-banner" data-motion={undoMotion} inert={undoMotion === "closing"} role="status" aria-live="polite">
          <div className="undo-banner-left">
            <span className="undo-pulse-dot" aria-hidden="true" />
            <span className="undo-banner-text">
              Order for <strong>{visibleUndo.customerName}</strong>{" "}
              {registerWrites.find((row) => row.id === visibleUndo.id)?.status || "completed"}{" "}
              <span className="undo-banner-price">₱{visibleUndo.total?.toFixed(2)}</span>
            </span>
          </div>
          <div className="undo-banner-actions">
            <button
              type="button"
              className="btn-undo-checkout"
              onClick={() => handleUndoOrder(visibleUndo.id)}
              style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}
            >
              <ArrowCounterClockwise size={13} weight="bold" style={{ color: "#ffffff" }} />
              <span style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}>Undo Checkout</span>
            </button>
            <button
              type="button"
              className="btn-undo-dismiss"
              onClick={dismissUndoBanner}
              aria-label="Dismiss undo notification"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        </div>
      )}

      {/* Completed Sale Receipt Modal */}
      <InstantReceiptModal
        order={receiptWrite?.status === "failed" ? null : completedReceiptModal}
        pendingSync={receiptWrite?.status === "pending"}
        onClose={() => setCompletedReceiptModal(null)}
        storeName={storeName}
        receiptConfig={receiptConfig}
        canUndo={Boolean(undoBanner && undoBanner.id === completedReceiptModal?.id)}
        onUndo={handleUndoOrder}
        showToast={showToast}
      />

      {/* First-Time Setup Wizard */}
      {showSetupWizard && (
        <Suspense fallback={null}>
          <SetupWizard
            isOpen={showSetupWizard}
            user={user}
            isDemoMode={isDemoMode}
            currentStoreName={storeName}
            currentStoreType={storeType}
            onComplete={async (newStoreName, newStoreType) => {
              setStoreIdentity(newStoreName, newStoreType);
              localStorage.setItem("elypos_setup_done", "true");
              if (user?.uid) {
                localStorage.setItem(`elypos_setup_done_${user.uid}`, "true");
              }
              if (!isDemoMode && user) {
                const { settingsDocRef } = getStorePaths(user, isOwnerAccount);
                setDoc(
                  settingsDocRef,
                  {
                    store_name: newStoreName,
                    store_type: newStoreType,
                    setup_done: true
                  },
                  { merge: true }
                ).catch(console.error);
              }
              setShowSetupWizard(false);
              setTimeout(() => { handleStartFullTour(); }, 300);
            }}
            onSkip={() => {
              localStorage.setItem("elypos_setup_done", "true");
              if (user?.uid) {
                localStorage.setItem(`elypos_setup_done_${user.uid}`, "true");
              }
              if (!isDemoMode && user) {
                const { settingsDocRef } = getStorePaths(user, isOwnerAccount);
                setDoc(settingsDocRef, { setup_done: true }, { merge: true }).catch(console.error);
              }
              setShowSetupWizard(false);
            }}
          />
        </Suspense>
      )}

      {/* Global Toast */}
      {visibleToast && (
        <div
          key={visibleToast.id}
          className={`toast toast-${visibleToast.tone}`}
          data-motion={toastMotion}
          inert={toastMotion === "closing"}
          role={visibleToast.tone === "error" ? "alert" : "status"}
          aria-live={visibleToast.tone === "error" ? "assertive" : "polite"}
        >
          <span className="toast-icon-wrap" aria-hidden="true">
            {visibleToast.tone === "error" ? (
              <XCircle size={18} weight="fill" className="toast-icon" />
            ) : visibleToast.tone === "warning" ? (
              <WarningCircle size={18} weight="fill" className="toast-icon" />
            ) : (
              <CheckCircle size={18} weight="fill" className="toast-icon" />
            )}
          </span>
          <span className="toast-text">{visibleToast.message}</span>
        </div>
      )}
    </div>
    </>
  );
}

function OwnerVerification({ user, logoutUser }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function verify(send) {
    setBusy(true);
    try {
      if (send) {
        await sendEmailVerification(user);
        setMessage("Check your inbox and spam folder, then return here after opening the link.");
      } else {
        await user.reload();
        if (user.emailVerified) {
          await user.getIdToken(true);
          window.location.reload();
          return;
        }
        setMessage("This address is still unverified. Open the link in your email first.");
      }
    } catch (error) {
      setMessage(error.code === "auth/too-many-requests"
        ? "Please wait a few minutes before trying again."
        : "Could not verify your account. Check your connection or sign in again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main style={{ margin: "10vh auto", maxWidth: 460, padding: 24, lineHeight: 1.6 }}>
      <h1>Verify your store email</h1>
      <p>Confirm {user.email} to open the register. Your store data will stay in place.</p>
      <div className="verification-actions">
        <button disabled={busy} onClick={() => verify(true)}>Send verification email</button>
        <button disabled={busy} onClick={() => verify(false)}>I verified my email</button>
        <button disabled={busy} onClick={logoutUser}>Sign out</button>
      </div>
      <p role="status">{message}</p>
    </main>
  );
}

export default function App() {
  const { user, isOwnerAccount, isDemoMode, logoutUser } = useAuth();
  const { toast, showToast } = useToast();
  const [rider, setRider] = useState(() =>
    parseDeliverySessionHash(window.location.hash)
  );

  useEffect(() => {
    const handleHashChange = () => {
      setRider(parseDeliverySessionHash(window.location.hash));
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  if (rider) {
    return (
      <Suspense fallback={<ViewFallback />}>
        <RiderManifestView key={rider.sessionId} sessionId={rider.sessionId} targetOrderId={rider.orderId} />
      </Suspense>
    );
  }

  // Keep both data providers unmounted until the owner has verified their email.
  if (isOwnerAccount && !user.emailVerified) {
    return <OwnerVerification user={user} logoutUser={logoutUser} />;
  }

  return (
    <StoreProvider key={isDemoMode ? "demo" : user ? "user:" + user.uid : "guest"} showToast={showToast}>
      <CartProvider showToast={showToast}>
        <PosTerminalShell toast={toast} showToast={showToast} />
      </CartProvider>
    </StoreProvider>
  );
}
