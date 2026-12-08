import React, { useEffect, useState } from "react";
import { CheckCircle, Check, Minus } from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import { formatPeso } from "../../utils/themeUtils";
import { roundCentavos, isDeliveryOrder } from "../../utils/moneyUtils";
import {
  createDeliverySession,
  endDeliverySession,
  getAddressPriority,
  getRiderSessionUrl,
  listenToDeliverySession
} from "../../services/deliverySessionService";
import { localDeliveryEnabled } from "../../firebaseClient";
import { DeliveryPushSetting } from "./DeliveryAlerts";

export default function DeliveryManifestView({
  orders = [],
  filterDate,
  setFilterDate,
  storeName,
  user = null,
  isDemoMode = false,
  activeDeliverySessions = [],
  deliveryTarget,
  showToast,
  onToggleStatus,
  onCaptureManifest
}) {
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  // Filter toggle: true = delivery orders only (default), false = show all
  const [deliveryOnly, setDeliveryOnly] = useState(true);
  const [riderName, setRiderName] = useState("");
  const [noteOverrides, setNoteOverrides] = useState({});
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const targetSessionId = deliveryTarget?.sessionId;
  const targetOrderId = deliveryTarget?.orderId;
  const [targetTrip, setTargetTrip] = useState(null);

  useEffect(() => {
    if (!targetSessionId) return;
    return listenToDeliverySession(
      targetSessionId,
      (trip) => setTargetTrip({ id: targetSessionId, trip: trip?.owner_uid === (isDemoMode ? "demo" : user?.uid) ? trip : null }),
      () => setTargetTrip({ id: targetSessionId, trip: null })
    );
  }, [targetSessionId, isDemoMode, user?.uid]);

  // Filter by date, optionally by delivery type, sort delivered to bottom
  const deliveryList = [...orders].filter(o => {
    const oDate = o.raw_date || (o.created_at ? o.created_at.slice(0, 10) : "");
    const dateMatch = !filterDate || oDate === filterDate;
    const typeMatch = !deliveryOnly || isDeliveryOrder(o);
    return dateMatch && typeMatch;
  }).sort((a, b) => {
    if (a.status === "Delivered" && b.status !== "Delivered") return 1;
    if (a.status !== "Delivered" && b.status === "Delivered") return -1;
    return 0;
  });

  const selectedOrders = orders
    .filter(o => selectedOrderIds.includes(o.id))
    .sort((a, b) => getAddressPriority(a.address) - getAddressPriority(b.address));

  const totalManifestAmount = roundCentavos(
    selectedOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  );

  const FLAG_LABELS = { 
    fragile: "🥚 Fragile", 
    cold: "🧊 Keep Cold", 
    bulky: "📦 Bulky", 
    care: "⚠️ Handle Care" 
  };

  const flagCounts = {};
  selectedOrders.forEach(o => {
    (o.items || []).forEach(it => {
      if (it.special_flag) {
        flagCounts[it.special_flag] = (flagCounts[it.special_flag] || 0) + 1;
      }
    });
  });
  const flagEntries = Object.entries(flagCounts);

  const allSelected = deliveryList.length > 0 && deliveryList.every(o => selectedOrderIds.includes(o.id));
  const someSelected = selectedOrderIds.length > 0 && !allSelected;

  const focusedTrip = targetTrip && targetTrip.id === targetSessionId ? targetTrip.trip : null;
  const activeSession = targetSessionId
    ? focusedTrip
    : activeDeliverySessions.find(s => s.date === filterDate) || activeDeliverySessions[0] || null;

  const activeSessionUrl = activeSession ? getRiderSessionUrl(activeSession.id) : "";
  const activeStops = Array.isArray(activeSession?.stops) ? activeSession.stops : [];
  const activeDeliveredCount = activeStops.filter(s => s.status === "Delivered").length;
  const focusedStop = activeStops.find((stop) => stop.orderId === targetOrderId);

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(deliveryList.map(o => o.id));
    }
  };

  const handleDeliveryOnlyToggle = (newDeliveryOnly) => {
    setDeliveryOnly(newDeliveryOnly);
    if (newDeliveryOnly) {
      // When switching back to delivery-only, remove any walk-in orders from selection
      const newList = [...orders].filter(o => {
        const oDate = o.raw_date || (o.created_at ? o.created_at.slice(0, 10) : "");
        return (!filterDate || oDate === filterDate) && isDeliveryOrder(o);
      });
      const validIds = new Set(newList.map(o => o.id));
      setSelectedOrderIds(prev => prev.filter(id => validIds.has(id)));
    }
  };

  const handleToggleOrder = (orderId) => {
    setSelectedOrderIds(prev => 
      prev.includes(orderId) ? prev.filter(i => i !== orderId) : [...prev, orderId]
    );
  };

  const handleNoteChange = (orderId, val) => {
    setNoteOverrides(prev => ({ ...prev, [orderId]: val }));
  };

  const handleStartLiveSession = async () => {
    if (selectedOrders.length === 0 || isCreatingSession) return;
    setIsCreatingSession(true);
    try {
      const created = await createDeliverySession({
        user,
        isDemoMode,
        storeName,
        date: filterDate,
        riderName,
        orders: selectedOrders,
        noteOverrides
      });
      const shareUrl = getRiderSessionUrl(created.id);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(shareUrl).catch(() => {});
      }
      if (showToast) {
        showToast("Live Rider Link created & copied!");
      }
    } catch (err) {
      if (showToast) {
        showToast("Could not create rider link: " + err.message);
      }
    } finally {
      setIsCreatingSession(false);
    }
  };

  const handleCopySessionLink = async () => {
    if (!activeSessionUrl) return;
    try {
      await navigator.clipboard.writeText(activeSessionUrl);
      setCopiedLink(true);
      if (showToast) showToast("Rider link copied!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      if (showToast) showToast("Copy failed — select link manually");
    }
  };

  const buildShareMessage = () => {
    const label = activeSession?.rider_name ? ` (${activeSession.rider_name})` : "";
    return `${storeName} Delivery Manifest${label} — ${activeSession?.date || filterDate} (${activeStops.length} stops):\n${activeSessionUrl}`;
  };

  const handleShareWhatsApp = () => {
    const msg = buildShareMessage();
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  const handleShareViber = () => {
    const msg = buildShareMessage();
    window.location.href = `viber://forward?text=${encodeURIComponent(msg)}`;
  };

  const handleShareSMS = () => {
    const msg = buildShareMessage();
    window.location.href = `sms:?&body=${encodeURIComponent(msg)}`;
  };

  const handleEndLiveSession = async () => {
    if (!activeSession || isEndingSession) return;
    setIsEndingSession(true);
    try {
      await endDeliverySession(activeSession.id);
      if (showToast) showToast("Live rider session closed");
    } catch (err) {
      if (showToast) showToast("Could not close session: " + err.message);
    } finally {
      setIsEndingSession(false);
    }
  };

  return (
    <div className="delivery-grid">
      <div className="delivery-step-select">
        <div className="pane-header">
          <h4>1. Selection (Delivered at Bottom)</h4>
          <input 
            type="date" 
            value={filterDate} 
            onChange={e => setFilterDate(e.target.value)} 
            className="date-input" 
          />
        </div>
        {localDeliveryEnabled && !isDemoMode && user && <DeliveryPushSetting key={user.uid} user={user} />}

        <div className="delivery-filter-tabs" role="group" aria-label="Filter orders by fulfillment type">
          <button
            type="button"
            className={`delivery-filter-tab ${deliveryOnly ? "active" : ""}`}
            onClick={() => handleDeliveryOnlyToggle(true)}
          >
            Delivery Only
          </button>
          <button
            type="button"
            className={`delivery-filter-tab ${!deliveryOnly ? "active" : ""}`}
            onClick={() => handleDeliveryOnlyToggle(false)}
          >
            All Orders
          </button>
        </div>

        <div className="delivery-rider-meta-bar">
          <input
            type="text"
            className="delivery-rider-name-input"
            placeholder="Rider name (optional)"
            value={riderName}
            onChange={e => setRiderName(e.target.value)}
            aria-label="Rider name for manifest"
          />
        </div>

        {deliveryList.length > 0 && (
          <div className="delivery-selection-toolbar">
            <button 
              type="button" 
              className="btn-select-all"
              onClick={handleToggleSelectAll}
              title={allSelected ? "Deselect all orders" : "Select all orders"}
            >
              <span className={`custom-checklist-box ${allSelected ? "checked" : someSelected ? "indeterminate" : ""}`}>
                {allSelected && <Check size={12} weight="bold" className="custom-check-icon" />}
                {someSelected && <Minus size={12} weight="bold" className="custom-check-icon" />}
              </span>
              <span>{allSelected ? "Deselect All" : "Select All"}</span>
            </button>
            <span className="selection-count-badge">
              {selectedOrderIds.length} of {deliveryList.length} selected
            </span>
          </div>
        )}

        <div className="order-selection-list">
          {deliveryList.length === 0 ? (
            <div className="history-empty">
              {deliveryOnly
                ? `No delivery orders on ${filterDate}.`
                : `No orders recorded on ${filterDate}.`}
            </div>
          ) : (
            deliveryList.map(o => {
              const isDelivered = o.status === 'Delivered';
              const isSelected = selectedOrderIds.includes(o.id);
              const noteValue =
                noteOverrides[o.id] !== undefined
                  ? noteOverrides[o.id]
                  : (o.delivery_notes || "");

              return (
                <div 
                  key={o.id} 
                  className={`order-sel-card ${isDelivered ? 'is-delivered' : ''} ${isSelected ? 'active' : ''}`}
                >
                  <div className="order-sel-main-row">
                    <div 
                      className="sel-click-area" 
                      role="checkbox"
                      aria-checked={isSelected}
                      tabIndex={0}
                      onClick={() => handleToggleOrder(o.id)}
                      onKeyDown={(e) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          handleToggleOrder(o.id);
                        }
                      }}
                    >
                      <span 
                        className={`custom-checklist-box ${isSelected ? "checked" : ""}`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check size={12} weight="bold" className="custom-check-icon" />}
                      </span>
                      <div className="o-info">
                        <div className="o-info-top">
                          <strong className="o-customer-name">
                            {o.customer_name || "Customer"} 
                            {isDelivered && (
                              <span className="delivered-tag" title="Delivered">
                                <CheckCircle size={13} weight="fill" /> Delivered
                              </span>
                            )}
                          </strong>
                          {o.total ? (
                            <span className="o-amount-tag">{formatPeso(o.total)}</span>
                          ) : null}
                        </div>
                        <p className="o-address">{o.address || "No address provided"}</p>
                        {!isSelected && noteValue && (
                          <p className="o-note-preview">Note: {noteValue}</p>
                        )}
                      </div>
                    </div>
                    <button 
                      type="button" 
                      className="btn-status-toggle" 
                      onClick={() => onToggleStatus(o.id, o.status, o.raw_date)}
                      title={isDelivered ? "Mark as Pending Delivery" : "Mark as Delivered"}
                    >
                      {isDelivered ? "Undo" : "Done"}
                    </button>
                  </div>

                  {isSelected && (
                    <input
                      type="text"
                      className="o-note-inline-input"
                      placeholder="Add address notes / landmarks for rider..."
                      value={noteValue}
                      onChange={(e) => handleNoteChange(o.id, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Delivery note for ${o.customer_name || "customer"}`}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="delivery-step-preview">
        <div className="preview-top-bar">
          <h4>2. Manifest Preview</h4>
          {selectedOrderIds.length > 0 && (
            <div className="preview-action-group">
              <button
                type="button"
                className="btn-download-manifest"
                onClick={onCaptureManifest}
              >
                <ButtonIcon name="download" size={15} color="#ffffff" />
                <span>Download Image</span>
              </button>
              <button
                type="button"
                className="btn-start-rider-link"
                onClick={handleStartLiveSession}
                disabled={isCreatingSession}
                title="Create an interactive mobile link for your rider"
              >
                <ButtonIcon name="share" size={15} color="#ffffff" />
                <span>{isCreatingSession ? "Creating..." : "Start Live Rider Link"}</span>
              </button>
            </div>
          )}
        </div>

        {targetSessionId && !activeSession && (
          <p role="status">{targetTrip?.id === targetSessionId ? "Delivery trip unavailable." : "Loading delivery trip…"}</p>
        )}
        {activeSession && (
          <div className="delivery-session-panel">
            <div className="delivery-session-head">
              <div className="delivery-session-title-group">
                <strong className="delivery-session-title">
                  {activeSession.status === "active" ? "Active Rider Link" : "Closed Delivery Trip"}
                  {activeSession.rider_name ? ` · ${activeSession.rider_name}` : ""}
                </strong>
                <span className="delivery-session-progress">
                  {activeDeliveredCount} of {activeStops.length} stops delivered
                </span>
              </div>
              <button
                type="button"
                className="btn-end-session"
                onClick={handleEndLiveSession}
                disabled={isEndingSession || activeSession.status !== "active"}
              >
                {activeSession.status !== "active" ? "Closed" : isEndingSession ? "Closing..." : "End Session"}
              </button>
            </div>
            {focusedStop && (
              <div className="delivery-alert-target" data-alert-target>
                <strong>{focusedStop.customer_name}</strong>
                <span>{focusedStop.status} · {focusedStop.address}</span>
                {focusedStop.delivery_notes && <span>{focusedStop.delivery_notes}</span>}
              </div>
            )}

            <div className="delivery-session-link-row">
              <input
                type="text"
                readOnly
                value={activeSessionUrl}
                onFocus={(e) => e.target.select()}
                className="delivery-session-url-input"
                aria-label="Live rider session URL"
              />
              <button
                type="button"
                className={`btn-session-tool ${copiedLink ? "copied" : ""}`}
                onClick={handleCopySessionLink}
              >
                <ButtonIcon
                  name={copiedLink ? "check" : "copy"}
                  size={14}
                  color={copiedLink ? "#ffffff" : "#334155"}
                />
                <span>{copiedLink ? "Copied" : "Copy"}</span>
              </button>
              <a
                href={`#delivery/${activeSession.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-session-tool btn-session-open"
              >
                <ButtonIcon name="arrowRight" size={14} color="#0284c7" />
                <span>Open</span>
              </a>
            </div>

            <div className="delivery-session-share-row">
              <button
                type="button"
                className="receipt-channel-btn btn-sms"
                onClick={handleShareSMS}
              >
                <ButtonIcon name="chatDots" size={13} color="#0284c7" />
                <span>SMS</span>
              </button>
              <button
                type="button"
                className="receipt-channel-btn btn-viber"
                onClick={handleShareViber}
              >
                <ButtonIcon name="chatDots" size={13} color="#7c3aed" />
                <span>Viber</span>
              </button>
              <button
                type="button"
                className="receipt-channel-btn btn-whatsapp"
                onClick={handleShareWhatsApp}
              >
                <ButtonIcon name="whatsapp" size={13} color="#16a34a" />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
        )}

        <div id="manifest-area-capture" className="manifest-sheet">
          <div className="manifest-header">
            <h2>{storeName.toUpperCase()}'S RIDER MANIFEST</h2>
            <div className="manifest-meta">
              <span>Date: {filterDate}</span>
              <span>Rider: {riderName.trim() || "_________________"}</span>
            </div>
          </div>

          {flagEntries.length > 0 && (
            <div className="manifest-flag-alert">
              <div className="manifest-flag-list">
                {flagEntries.map(([key, count]) => (
                  <span key={key} className={`manifest-flag-pill flag-${key}`}>
                    {FLAG_LABELS[key]} — {count} order{count > 1 ? "s" : ""}
                  </span>
                ))}
              </div>
            </div>
          )}

          <table className="manifest-table">
            <thead>
              <tr>
                <th>CUSTOMER</th>
                <th>ADDRESS</th>
                <th style={{ textAlign: 'right' }}>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {selectedOrders.length === 0 ? (
                <tr>
                  <td colSpan="3" style={{ textAlign: "center", padding: "24px", color: "var(--text-subtle)" }}>
                    Select one or more orders from the left list to populate the rider manifest.
                  </td>
                </tr>
              ) : (
                selectedOrders.map(o => {
                  const finalNote =
                    noteOverrides[o.id] !== undefined
                      ? noteOverrides[o.id]
                      : (o.delivery_notes || "");

                  return (
                    <tr key={o.id}>
                      <td>
                        <div className="manifest-customer-cell">
                          <strong>
                            {o.customer_name ? o.customer_name.toUpperCase() : "CUSTOMER"}
                            {o.status === "Delivered" && (
                              <span className="manifest-row-delivered">✓ Delivered</span>
                            )}
                          </strong>
                          {(o.items || []).filter(it => it.special_flag).map((it, i) => {
                            const emoji = 
                              it.special_flag === "fragile" ? "🥚" : 
                              it.special_flag === "cold" ? "🧊" : 
                              it.special_flag === "bulky" ? "📦" : "⚠️";
                            return (
                              <span key={i} className={`manifest-item-flag flag-${it.special_flag}`}>
                                {emoji} {it.name}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td>
                        <div>
                          {o.address && (o.address.startsWith('4') || o.address.startsWith('3') || o.address.startsWith('2') || o.address.startsWith('1')) 
                            ? `Phase ${o.address}` 
                            : o.address}
                        </div>
                        {finalNote && (
                          <div className="manifest-note-sub">Note: {finalNote}</div>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: '800' }}>
                        {formatPeso(o.total || 0)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          <div className="manifest-total-line">
            TOTAL: {formatPeso(totalManifestAmount)}
          </div>
        </div>
      </div>
    </div>
  );
}
