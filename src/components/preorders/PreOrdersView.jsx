import React, { useState, useMemo, useEffect } from "react";
import {
  MagnifyingGlass,
  X,
  ClipboardText,
  Basket,
  CheckCircle,
  Clock,
  Truck,
  Storefront,
  MapPin,
  PencilSimple,
  Trash,
  Check,
  CalendarBlank,
  CaretDown
} from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import ConfirmModal from "../shared/ConfirmModal";
import PreOrderFormModal from "./PreOrderFormModal";
import { buildBuyingSummary } from "../../services/preOrderService";
import { getLocalDateKey } from "../../data/demoSeed";
import { captureElementToPng } from "../../utils/exportImage";
import { isDeliveryOrder } from "../../utils/moneyUtils";

const BUYING_CHECKED_STORAGE_KEY = "elypos_buying_checked_v1";

function loadCheckedKeys() {
  try {
    const raw = localStorage.getItem(BUYING_CHECKED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatTargetDateLabel(dateStr, todayKey, tomorrowKey) {
  if (!dateStr) return "Scheduled";
  if (dateStr === todayKey) return `Today (${dateStr})`;
  if (dateStr === tomorrowKey) return `Tomorrow (${dateStr})`;
  return dateStr;
}

export default function PreOrdersView({
  preOrders = [],
  fruits = [],
  onSavePreOrder,
  onDeletePreOrder,
  onReopenPreOrder,
  onOpenInPos,
  showToast
}) {
  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);
  const tomorrowKey = useMemo(
    () => getLocalDateKey(new Date(Date.now() + 86400000)),
    []
  );

  const [subTab, setSubTab] = useState("orders"); // "orders" | "buying"
  const [statusFilter, setStatusFilter] = useState("pending"); // "pending" | "fulfilled"
  const [dateFilterMode, setDateFilterMode] = useState("all"); // "all" | "tomorrow" | "today" | "custom"
  const [customDate, setCustomDate] = useState(tomorrowKey);
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPreOrder, setEditingPreOrder] = useState(null);
  const [pendingDeletePreOrder, setPendingDeletePreOrder] = useState(null);
  const [checkedBuyingKeys, setCheckedBuyingKeys] = useState(loadCheckedKeys);

  useEffect(() => {
    try {
      localStorage.setItem(
        BUYING_CHECKED_STORAGE_KEY,
        JSON.stringify(checkedBuyingKeys)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [checkedBuyingKeys]);

  const pendingOrders = useMemo(
    () => preOrders.filter((po) => po.status !== "fulfilled"),
    [preOrders]
  );
  const fulfilledOrders = useMemo(
    () => preOrders.filter((po) => po.status === "fulfilled"),
    [preOrders]
  );

  const dateMatches = (po) => {
    if (dateFilterMode === "all") return true;
    if (dateFilterMode === "tomorrow") return po.target_date === tomorrowKey;
    if (dateFilterMode === "today") return po.target_date === todayKey;
    if (dateFilterMode === "custom") return !customDate || po.target_date === customDate;
    return true;
  };

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const base = statusFilter === "fulfilled" ? fulfilledOrders : pendingOrders;

    return base.filter((po) => {
      if (!dateMatches(po)) return false;
      if (!q) return true;
      return (
        (po.customer_name || "").toLowerCase().includes(q) ||
        (po.address || "").toLowerCase().includes(q) ||
        (po.items || []).some((it) => (it.name || "").toLowerCase().includes(q))
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOrders, fulfilledOrders, statusFilter, dateFilterMode, customDate, todayKey, tomorrowKey, searchTerm]);

  const buyingSourceOrders = useMemo(
    () => pendingOrders.filter(dateMatches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingOrders, dateFilterMode, customDate, todayKey, tomorrowKey]
  );

  const buyingSummary = useMemo(
    () => buildBuyingSummary(buyingSourceOrders),
    [buyingSourceOrders]
  );

  const totalItemsPending = useMemo(
    () =>
      pendingOrders.reduce(
        (sum, po) => sum + (Array.isArray(po.items) ? po.items.length : 0),
        0
      ),
    [pendingOrders]
  );

  const toggleBuyingCheck = (key) => {
    setCheckedBuyingKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleCopyBuyingList = async () => {
    if (buyingSummary.length === 0) return;
    const dateLabel =
      dateFilterMode === "tomorrow"
        ? `Tomorrow (${tomorrowKey})`
        : dateFilterMode === "today"
          ? `Today (${todayKey})`
          : dateFilterMode === "custom"
            ? customDate
            : "All Pending Pre-Orders";

    const lines = [
      `MARKET BUYING LIST — ${dateLabel}`,
      `${buyingSourceOrders.length} customer pre-order(s)`,
      ""
    ];
    buyingSummary.forEach((item) => {
      const qtyPart =
        item.totalRequestedQty > 0
          ? `${item.totalRequestedQty} ${item.unit}`
          : "";
      const unweighedPart =
        item.unweighedCount > 0
          ? `${qtyPart ? " + " : ""}${item.unweighedCount} to weigh`
          : "";
      lines.push(`[ ] ${item.name}: ${qtyPart}${unweighedPart} (${item.orderCount} orders)`);
    });

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showToast?.("Buying list copied to clipboard");
    } catch {
      showToast?.("Could not copy automatically");
    }
  };

  const handleDownloadBuyingImage = async () => {
    await captureElementToPng(
      "buying-list-capture",
      `Market_Buying_List_${dateFilterMode === "custom" ? customDate : todayKey}.png`,
      {
        onSuccess: (msg) => showToast?.(msg || "Buying list saved"),
        onError: (err) => showToast?.("Export failed: " + err)
      }
    );
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeletePreOrder) return;
    const target = pendingDeletePreOrder;
    setPendingDeletePreOrder(null);
    await onDeletePreOrder?.(target.id);
  };

  return (
    <div className="orders-screen preorders-screen">
      {/* Top KPI + Action Header */}
      <div className="preorders-top-bar">
        <div className="preorders-kpis">
          <div className="preorders-kpi-pill kpi-pending">
            <Clock size={16} weight="bold" />
            <span>
              <strong>{pendingOrders.length}</strong> Pending Pre-Orders
            </span>
          </div>
          <div className="preorders-kpi-pill kpi-items">
            <Basket size={16} weight="bold" />
            <span>
              <strong>{totalItemsPending}</strong> Requested Lines
            </span>
          </div>
          <div className="preorders-kpi-pill kpi-fulfilled">
            <CheckCircle size={16} weight="bold" />
            <span>
              <strong>{fulfilledOrders.length}</strong> Fulfilled
            </span>
          </div>
        </div>

        <button
          type="button"
          className="btn-new-preorder"
          onClick={() => {
            setEditingPreOrder(null);
            setIsFormOpen(true);
          }}
          style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}
        >
          <ButtonIcon name="plus" size={16} color="#ffffff" />
          <span style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}>New Pre-Order</span>
        </button>
      </div>

      {/* Mode Switcher + Date Filter Bar */}
      <div className="orders-controls-bar preorders-controls">
        <div className="orders-search-filter-row">
          <div className="preorders-subtabs" role="tablist" aria-label="Pre-order workspace view">
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "orders"}
              className={`preorders-subtab-btn ${subTab === "orders" ? "active" : ""}`}
              onClick={() => setSubTab("orders")}
            >
              <ClipboardText size={16} weight="bold" />
              <span>Customer Orders</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "buying"}
              className={`preorders-subtab-btn ${subTab === "buying" ? "active" : ""}`}
              onClick={() => setSubTab("buying")}
            >
              <Basket size={16} weight="bold" />
              <span>Market Buying List ({buyingSummary.length})</span>
            </button>
          </div>

          <div className="orders-date-filters" role="group" aria-label="Target Date Filters">
            <button
              type="button"
              className={`orders-chip-btn ${dateFilterMode === "all" ? "active" : ""}`}
              onClick={() => setDateFilterMode("all")}
            >
              All Dates
            </button>
            <button
              type="button"
              className={`orders-chip-btn ${dateFilterMode === "tomorrow" ? "active" : ""}`}
              onClick={() => setDateFilterMode("tomorrow")}
            >
              Tomorrow
            </button>
            <button
              type="button"
              className={`orders-chip-btn ${dateFilterMode === "today" ? "active" : ""}`}
              onClick={() => setDateFilterMode("today")}
            >
              Today
            </button>
            <div
              className={`orders-date-picker-wrap ${
                dateFilterMode === "custom" ? "custom-active" : ""
              }`}
            >
              <CalendarBlank size={15} className="orders-calendar-icon" />
              <input
                type="date"
                className="orders-date-input"
                value={customDate}
                onChange={(e) => {
                  setCustomDate(e.target.value);
                  setDateFilterMode("custom");
                }}
                title="Filter by scheduled date"
              />
            </div>
          </div>
        </div>

        {subTab === "orders" && (
          <div className="orders-payment-filter-row">
            <div className="orders-payment-chips">
              <button
                type="button"
                className={`orders-pay-chip ${statusFilter === "pending" ? "active" : ""}`}
                onClick={() => setStatusFilter("pending")}
              >
                Pending ({pendingOrders.length})
              </button>
              <button
                type="button"
                className={`orders-pay-chip ${statusFilter === "fulfilled" ? "active" : ""}`}
                onClick={() => setStatusFilter("fulfilled")}
              >
                Fulfilled ({fulfilledOrders.length})
              </button>
            </div>

            <div className="orders-search-box preorder-search-box">
              <MagnifyingGlass size={16} className="orders-search-icon" />
              <input
                type="text"
                className="orders-search-input"
                placeholder="Search customer, address, or produce..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  className="orders-search-clear"
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear pre-order search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sub-view 1: Customer Pre-Orders List */}
      {subTab === "orders" && (
        <div className="history-cards-grid preorders-cards-grid">
          {filteredOrders.length === 0 ? (
            <div className="orders-empty-state">
              <ClipboardText size={44} className="orders-empty-icon" weight="duotone" />
              <h4>
                {statusFilter === "fulfilled"
                  ? "No Fulfilled Pre-Orders"
                  : "No Pending Pre-Orders"}
              </h4>
              <p>
                {statusFilter === "fulfilled"
                  ? "Pre-orders weighed and checked out in POS will appear here."
                  : "Tap \"New Pre-Order\" to log customer orders before buying."}
              </p>
              {statusFilter === "pending" && (
                <button
                  type="button"
                  className="btn-new-preorder"
                  onClick={() => {
                    setEditingPreOrder(null);
                    setIsFormOpen(true);
                  }}
                  style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}
                >
                  <ButtonIcon name="plus" size={16} color="#ffffff" />
                  <span style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}>Add First Pre-Order</span>
                </button>
              )}
            </div>
          ) : (
            filteredOrders.map((po) => {
              const isDelivery = isDeliveryOrder(po);
              const isFulfilled = po.status === "fulfilled";
              const items = Array.isArray(po.items) ? po.items : [];
              const isExpanded = expandedOrderId === po.id;
              const itemsId = `preorder-items-${po.id}`;

              return (
                <div
                  key={po.id}
                  className={`history-card preorder-card ${isFulfilled ? "is-fulfilled" : ""}`}
                >
                  <div className="history-card-header">
                    <div className="history-header-left">
                      <div className="history-or-wrap">
                        <span className="preorder-date-badge">
                          <CalendarBlank size={12} weight="bold" />
                          {formatTargetDateLabel(po.target_date, todayKey, tomorrowKey)}
                        </span>
                        <span
                          className={`order-type-badge ${
                            isDelivery ? "delivery" : "walkin-pill"
                          }`}
                        >
                          {isDelivery ? (
                            <>
                              <Truck size={12} weight="bold" /> Delivery
                            </>
                          ) : (
                            <>
                              <Storefront size={12} weight="bold" /> Walk-in
                            </>
                          )}
                        </span>
                      </div>
                      <h4 className="history-customer-name">{po.customer_name || "Customer"}</h4>
                      {isDelivery && po.address && (
                        <div className="history-address-line" title={po.address}>
                          <MapPin size={12} weight="bold" />
                          <span>{po.address}</span>
                        </div>
                      )}
                      {po.delivery_notes && (
                        <p className="preorder-notes-line">Note: {po.delivery_notes}</p>
                      )}
                    </div>

                    <span
                      className={`preorder-status-pill ${
                        isFulfilled ? "status-fulfilled" : "status-pending"
                      }`}
                    >
                      {isFulfilled ? "Fulfilled" : "Pending"}
                    </span>
                  </div>

                  <div className="workspace-disclosure" id={itemsId} data-open={isExpanded} inert={!isExpanded}>
                    <div className="preorder-card-items">
                      {items.length === 0 && <span>No items recorded</span>}
                      {items.map((it, idx) => {
                        const reqQty = Number(it.requested_qty ?? it.quantity) || 0;
                        return (
                          <span
                            key={it.cartId || `${it.name}-${idx}`}
                            className={`history-item-pill ${reqQty <= 0 ? "pill-toweigh" : ""}`}
                          >
                            <strong>
                              {reqQty > 0 ? `${reqQty} ${it.unit}` : `To Weigh (${it.unit})`}
                            </strong>{" "}
                            {it.name}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="history-card-actions">
                    <button
                      type="button"
                      className="preorder-card-toggle history-items-count"
                      aria-expanded={isExpanded}
                      aria-controls={itemsId}
                      aria-label={`${items.length} ${items.length === 1 ? "item" : "items"} for ${po.customer_name || "customer"}`}
                      onClick={() => setExpandedOrderId(isExpanded ? null : po.id)}
                    >
                      <CaretDown size={13} weight="bold" aria-hidden="true" />
                      <span>
                        {items.length} {items.length === 1 ? "item" : "items"}
                      </span>
                    </button>

                    <div className="history-actions-btns">
                      {!isFulfilled ? (
                        <>
                          <button
                            type="button"
                            className="btn-open-in-pos"
                            onClick={() => onOpenInPos?.(po)}
                            title="Load into POS Register to weigh & complete sale"
                            style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}
                          >
                            <ButtonIcon name="shoppingCart" size={14} color="#ffffff" />
                            <span style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }}>Open in POS</span>
                          </button>
                          <button
                            type="button"
                            className="btn-edit-order"
                            onClick={() => {
                              setEditingPreOrder(po);
                              setIsFormOpen(true);
                            }}
                            title="Edit pre-order items or customer info"
                            aria-label={`Edit pre-order for ${po.customer_name}`}
                          >
                            <PencilSimple size={15} weight="bold" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn-reopen-preorder"
                          onClick={() => onReopenPreOrder?.(po.id)}
                          title="Move back to Pending pre-orders"
                        >
                          <ButtonIcon name="arrowClockwise" size={14} color="#334155" />
                          <span>Reopen</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn-delete-order"
                        onClick={() => setPendingDeletePreOrder(po)}
                        title="Delete pre-order"
                        aria-label={`Delete pre-order for ${po.customer_name}`}
                      >
                        <Trash size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Buying List */}
      {subTab === "buying" && (
        <div className="buying-list-panel">
          <div className="buying-list-toolbar">
            <div>
              <h4>Market Buying Checklist</h4>
              <p>
                Consolidated from <strong>{buyingSourceOrders.length}</strong> pending pre-order
                {buyingSourceOrders.length === 1 ? "" : "s"}. Tap items as you buy them.
              </p>
            </div>
            {buyingSummary.length > 0 && (
              <div className="buying-list-actions">
                {checkedBuyingKeys.length > 0 && (
                  <button
                    type="button"
                    className="btn-export-orders-csv"
                    onClick={() => setCheckedBuyingKeys([])}
                  >
                    Clear Checks
                  </button>
                )}
                <button
                  type="button"
                  className="btn-export-orders-csv"
                  onClick={handleCopyBuyingList}
                >
                  <ButtonIcon name="copy" size={14} color="#334155" />
                  <span>Copy List</span>
                </button>
                <button
                  type="button"
                  className="btn-download-manifest"
                  onClick={handleDownloadBuyingImage}
                >
                  <ButtonIcon name="download" size={14} color="#ffffff" />
                  <span>Save Image</span>
                </button>
              </div>
            )}
          </div>

          <div id="buying-list-capture" className="buying-list-sheet">
            {buyingSummary.length === 0 ? (
              <div className="orders-empty-state">
                <Basket size={44} className="orders-empty-icon" weight="duotone" />
                <h4>Nothing to Buy Yet</h4>
                <p>No pending pre-orders match the selected date filter.</p>
              </div>
            ) : (
              <div className="buying-items-grid">
                {buyingSummary.map((entry) => {
                  const isChecked = checkedBuyingKeys.includes(entry.key);
                  return (
                    <div
                      key={entry.key}
                      role="checkbox"
                      aria-checked={isChecked}
                      tabIndex={0}
                      className={`buying-item-card ${isChecked ? "is-checked" : ""}`}
                      onClick={() => toggleBuyingCheck(entry.key)}
                      onKeyDown={(e) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          toggleBuyingCheck(entry.key);
                        }
                      }}
                    >
                      <div className="buying-item-head">
                        <span className={`custom-checklist-box ${isChecked ? "checked" : ""}`}>
                          {isChecked && (
                            <Check size={12} weight="bold" className="custom-check-icon" />
                          )}
                        </span>
                        <div className="buying-item-title-wrap">
                          <strong>{entry.name}</strong>
                          <span className="buying-item-meta">
                            {entry.orderCount}{" "}
                            {entry.orderCount === 1 ? "customer" : "customers"}
                          </span>
                        </div>
                        <div className="buying-item-total-pill">
                          {entry.totalRequestedQty > 0 && (
                            <span>
                              {entry.totalRequestedQty} {entry.unit}
                            </span>
                          )}
                          {entry.unweighedCount > 0 && (
                            <span className="buying-unweighed-tag">
                              {entry.totalRequestedQty > 0 ? " + " : ""}
                              {entry.unweighedCount} TBD
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="buying-customers-row">
                        {entry.customers.map((c, idx) => (
                          <span
                            key={`${c.preOrderId}-${idx}`}
                            className="buying-customer-chip"
                          >
                            {c.customerName}:{" "}
                            <strong>
                              {c.qty > 0 ? `${c.qty} ${c.unit}` : "To Weigh"}
                            </strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <PreOrderFormModal
        isOpen={isFormOpen}
        initialPreOrder={editingPreOrder}
        fruits={fruits}
        onSave={onSavePreOrder}
        onClose={() => {
          setIsFormOpen(false);
          setEditingPreOrder(null);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeletePreOrder)}
        title="Delete Pre-Order?"
        message={
          pendingDeletePreOrder
            ? `Remove the pre-order for "${pendingDeletePreOrder.customer_name || "Customer"}"? This cannot be undone.`
            : ""
        }
        confirmLabel="Delete Pre-Order"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeletePreOrder(null)}
      />
    </div>
  );
}
