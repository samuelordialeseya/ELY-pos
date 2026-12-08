import React from "react";
import { 
  SquaresFour, 
  ShoppingCart, 
  CalendarCheck,
  Package, 
  ClipboardText, 
  Truck, 
  Gear, 
  Question,
  CloudCheck,
  WifiSlash,
  Flask,
  Database,
  ArrowsClockwise
} from "@phosphor-icons/react";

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
    ? `Last synced ${syncStatus.lastSyncedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : "";

  switch (state) {
    case "demo":
      return {
        cls: "sync-demo",
        label: "Sandbox",
        Icon: Flask,
        spin: false,
        badge: 0,
        title: "Demo Sandbox Mode (local sample data, no cloud writes)"
      };
    case "offline":
      return {
        cls: "sync-offline",
        label: "Offline",
        Icon: WifiSlash,
        spin: false,
        badge: pending,
        title: pending > 0
          ? `Offline · ${pending} pending ${pending === 1 ? "change" : "changes"} queued locally`
          : "Offline · Orders save locally and sync automatically once online"
      };
    case "syncing":
      return {
        cls: "sync-syncing",
        label: "Syncing",
        Icon: ArrowsClockwise,
        spin: true,
        badge: pending,
        title: `Syncing ${pending} local ${pending === 1 ? "change" : "changes"} to cloud`
      };
    case "cached":
      return {
        cls: "sync-cached",
        label: "Cached",
        Icon: Database,
        spin: false,
        badge: 0,
        title: lastSyncStr
          ? `Serving from local cache · ${lastSyncStr}`
          : "Serving data from local IndexedDB cache"
      };
    case "synced":
    default:
      return {
        cls: "sync-synced",
        label: "Synced",
        Icon: CloudCheck,
        spin: false,
        badge: 0,
        title: lastSyncStr ? `Cloud connected · ${lastSyncStr}` : "Cloud connected and up to date"
      };
  }
}

export default function PosSidebar({
  storeName,
  view,
  setView,
  onStartTour,
  syncStatus,
  pendingPreOrderCount = 0
}) {
  const pill = getSyncPillConfig(syncStatus);
  const SyncIcon = pill.Icon;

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
          <span className="nav-label-ipad">Dash</span>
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
          title="Wednesday Pre-Orders & Market Buying List"
        >
          <span className="nav-icon"><CalendarCheck size={20} weight="bold" /></span>
          <span className="nav-text">Pre-Orders</span>
          <span className="nav-label-ipad">Pre-Ord</span>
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
        <button
          type="button"
          className={`nav-item ${view === 'settings' ? 'active' : ''}`}
          onClick={() => setView('settings')}
          aria-label="Store Settings and Customization"
          aria-current={view === 'settings' ? 'page' : undefined}
          title="Store Settings"
        >
          <span className="nav-icon"><Gear size={20} weight="bold" /></span>
          <span className="nav-text">Settings</span>
          <span className="nav-label-ipad">Settings</span>
        </button>
      </nav>
      <div className="sidebar-footer">
        <div className={`sidebar-status-pill ${pill.cls}`} title={pill.title}>
          <SyncIcon size={14} weight="bold" className={pill.spin ? "sync-spin" : ""} />
          <span className="sidebar-status-text">{pill.label}</span>
          {pill.badge > 0 && (
            <span className="sync-pending-badge">{pill.badge}</span>
          )}
        </div>
        <button
          type="button"
          className="sidebar-help-btn"
          onClick={() => onStartTour(view)}
          title="Interactive Tour & Guide"
          aria-label="Interactive Tour & Guide"
        >
          <Question size={16} weight="bold" />
        </button>
      </div>
    </aside>
  );
}
