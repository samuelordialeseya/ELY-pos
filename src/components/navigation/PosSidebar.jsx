import React from "react";
import ButtonIcon from "../common/ButtonIcon";
import { 
  SquaresFour, 
  ShoppingCart, 
  CalendarCheck,
  Package, 
  ClipboardText, 
  Truck, 
  Gear, 
} from "@phosphor-icons/react";

const APP_VERSION = import.meta.env.VITE_APP_VERSION || "dev";
const BUILD_DATE_TEXT = import.meta.env.VITE_BUILD_DATE
  ? new Date(import.meta.env.VITE_BUILD_DATE).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
  : "locally";

// Typographic helper: keeps coordinating conjunctions and trailing words grouped to prevent awkward line breaks
function formatBrandName(name) {
  if (!name || typeof name !== "string") return name;
  return name
    .trim()
    .replace(/[ \t]+(and|&|\+|with|or|for)[ \t]+/gi, " $1\u00A0")
    .replace(/[ \t]+([^ \t\u00A0]+)$/, "\u00A0$1");
}

function getSyncPillConfig(syncStatus) {
  const state = syncStatus?.state || "synced";
  const pending = syncStatus?.pendingCount || 0;
  const lastSyncStr = syncStatus?.lastSyncedAt
    ? `Last update ${syncStatus.lastSyncedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
    : "";

  switch (state) {
    case "review":
      return { cls: "sync-offline", label: "Review", iconName: "database", color: "#b91c1c", spin: false, tone: "warning",
        badge: 0, title: "A sale needs checking. Open History before retrying." };
    case "demo":
      return {
        cls: "sync-demo",
        label: "Sandbox",
        iconName: "flask",
        color: "#475569",
        spin: false,
        badge: 0,
        title: "Demo mode: sample data only. Nothing is saved to the cloud."
      };
    case "offline":
      return {
        cls: "sync-offline",
        label: "Offline",
        iconName: "wifiSlash",
        color: "#b91c1c",
        spin: false,
        tone: "warning",
        badge: pending,
        title: pending > 0
          ? `Offline. ${pending} ${pending === 1 ? "change is" : "changes are"} saved on this device and will upload when the internet is back.`
          : "Offline. Sales save on this device and upload when the internet is back."
      };
    case "syncing":
      return {
        cls: "sync-syncing",
        label: "Syncing",
        iconName: "arrowsClockwise",
        color: "#b45309",
        spin: true,
        badge: pending,
        title: `Uploading ${pending} saved ${pending === 1 ? "change" : "changes"} to the cloud.`
      };
    case "cached":
      return {
        cls: "sync-cached",
        label: "Cached",
        iconName: "database",
        color: "#0369a1",
        spin: false,
        badge: 0,
        title: lastSyncStr
          ? `Showing data saved on this device. ${lastSyncStr}`
          : "Showing data saved on this device."
      };
    case "synced":
    default:
      return {
        cls: "sync-synced",
        label: "Synced",
        iconName: "cloudCheck",
        color: "#15803d",
        spin: false,
        badge: 0,
        title: lastSyncStr ? `All sales are saved to the cloud. ${lastSyncStr}` : "All sales are saved to the cloud."
      };
  }
}

export default function PosSidebar({
  storeName,
  view,
  setView,
  syncStatus,
  pendingPreOrderCount = 0,
  showToast
}) {
  const pill = getSyncPillConfig(syncStatus);

  return (
    <aside className="sidebar">
      <div className="brand" title={`Active Store: ${storeName}`}>
        <div className="brand-logo-wrap">
          <img src="/ely-logo.png" alt="ELY" className="brand-logo-img" />
        </div>
        <h2 className="brand-text">{formatBrandName(storeName)}</h2>
      </div>
      <nav className="nav-links" aria-label="Terminal Navigation">
        <button
          type="button"
          className={`nav-item ${view === 'dashboard' ? 'active' : ''}`}
          onClick={() => setView('dashboard')}
          aria-label="Dashboard"
          aria-current={view === 'dashboard' ? 'page' : undefined}
          title="Dashboard Overview"
        >
          <span className="nav-icon"><SquaresFour size={20} weight="bold" /></span>
          <span className="nav-text">Dashboard</span>
          <span className="nav-label-ipad">Dashboard</span>
        </button>
        <button
          type="button"
          className={`nav-item ${view === 'pos' ? 'active' : ''}`}
          onClick={() => setView('pos')}
          aria-label="Point of Sale Register"
          aria-current={view === 'pos' ? 'page' : undefined}
          title="POS Cashier Register"
        >
          <span className="nav-icon"><ShoppingCart size={20} weight="bold" /></span>
          <span className="nav-text">POS Register</span>
          <span className="nav-label-ipad">POS</span>
        </button>
        <button
          type="button"
          className={`nav-item ${view === 'preorders' ? 'active' : ''}`}
          onClick={() => setView('preorders')}
          aria-label="Pre-Orders and Buying List"
          aria-current={view === 'preorders' ? 'page' : undefined}
          title="Pre-Orders & Market Buying List"
        >
          <span className="nav-icon"><CalendarCheck size={20} weight="bold" /></span>
          <span className="nav-text">Pre-Orders</span>
          <span className="nav-label-ipad">Pre-orders</span>
          {pendingPreOrderCount > 0 && (
            <span className="nav-preorder-badge">{pendingPreOrderCount}</span>
          )}
        </button>
        <button
          type="button"
          className={`nav-item ${view === 'inventory' ? 'active' : ''}`}
          onClick={() => setView('inventory')}
          aria-label="Product Catalog and Inventory"
          aria-current={view === 'inventory' ? 'page' : undefined}
          title="Inventory Catalog"
        >
          <span className="nav-icon"><Package size={20} weight="bold" /></span>
          <span className="nav-text">Inventory Pro</span>
          <span className="nav-label-ipad">Catalog</span>
        </button>
        <button
          type="button"
          className={`nav-item ${view === 'orders' ? 'active' : ''}`}
          onClick={() => setView('orders')}
          aria-label="Transaction and Order History"
          aria-current={view === 'orders' ? 'page' : undefined}
          title="Transaction History"
        >
          <span className="nav-icon"><ClipboardText size={20} weight="bold" /></span>
          <span className="nav-text">Order History</span>
          <span className="nav-label-ipad">History</span>
        </button>
        <button
          type="button"
          className={`nav-item ${view === 'delivery' ? 'active' : ''}`}
          onClick={() => setView('delivery')}
          aria-label="Delivery Manifests"
          aria-current={view === 'delivery' ? 'page' : undefined}
          title="Delivery Manifests"
        >
          <span className="nav-icon"><Truck size={20} weight="bold" /></span>
          <span className="nav-text">Delivery</span>
          <span className="nav-label-ipad">Delivery</span>
        </button>
      </nav>
      <div className="sidebar-footer">
        <div className="sidebar-status-stack">
        {/* A button, not a hover tooltip: tapping it says what the status means. */}
        <button
          type="button"
          className={`sidebar-status-pill ${pill.cls}`}
          title={pill.title}
          aria-label={`Sync status: ${pill.title}`}
          onClick={() => showToast?.(pill.title, pill.tone)}
        >
          {/* Icon as an <img>: an inline SVG here made iPad Safari paint the label in the wrong colour. */}
          <ButtonIcon name={pill.iconName} size={16} color={pill.color} className={pill.spin ? "sync-spin" : ""} />
          <span className="sidebar-status-text">{pill.label}</span>
          {pill.badge > 0 && (
            <span className="sync-pending-badge">{pill.badge}</span>
          )}
        </button>
        <button
          type="button"
          className="sidebar-version-pill"
          title={`ELY.pos version ${APP_VERSION}, built ${BUILD_DATE_TEXT}`}
          aria-label={`App version ${APP_VERSION}`}
          onClick={() => showToast?.(`ELY.pos v${APP_VERSION} · built ${BUILD_DATE_TEXT}`)}
        >
          v{APP_VERSION}
        </button>
        </div>
        <button
          type="button"
          className="sidebar-settings-btn"
          onClick={() => setView('settings')}
          title="Store Settings"
          aria-label="Store Settings"
          aria-current={view === 'settings' ? 'page' : undefined}
        >
          <Gear size={18} weight="bold" />
        </button>
      </div>
    </aside>
  );
}
