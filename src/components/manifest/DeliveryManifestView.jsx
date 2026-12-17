import React, { useEffect, useState } from "react";
import { Check, Minus } from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import { deliveryAmounts } from "../../services/deliveryStopStatus";
import { getOrderDateKey } from "../../utils/dateUtils";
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
import { captureElementToPng } from "../../utils/exportImage";

function DeliveryManifestView({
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
  const [isSavingTripPicture, setIsSavingTripPicture] = useState(false);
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

  // Only currently pending stops can enter a new manifest or rider link.
  const deliveryList = [...orders].filter(o => {
    const oDate = o.raw_date || getOrderDateKey(o);
    const dateMatch = !filterDate || oDate === filterDate;
    const typeMatch = !deliveryOnly || isDeliveryOrder(o);
    return dateMatch && typeMatch;
  });
  const pending = deliveryList.filter(o => o.status !== "Delivered");
  const delivered = deliveryList.filter(o => o.status === "Delivered");
  const selectedOrders = pending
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

  const allSelected = pending.length > 0 && selectedOrders.length === pending.length;
  const someSelected = selectedOrders.length > 0 && !allSelected;

  const focusedTrip = targetTrip && targetTrip.id === targetSessionId ? targetTrip.trip : null;
  const activeSession = targetSessionId
    ? focusedTrip
    : activeDeliverySessions.find(s => s.date === filterDate) || activeDeliverySessions[0] || null;

  const activeSessionUrl = activeSession ? getRiderSessionUrl(activeSession.id) : "";
  const activeStops = Array.isArray(activeSession?.stops) ? activeSession.stops : [];
  const amounts = deliveryAmounts(activeStops);
  const activeDeliveredCount = activeStops.filter(s => s.status === "Delivered").length;
  const focusedStop = activeStops.find((stop) => stop.orderId === targetOrderId);

  // Picture of the live trip (not the current selection) for the Share button.
  const tripSheetId = activeSession ? `rider-trip-sheet-${activeSession.id}` : "";

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(pending.map(o => o.id));
    }
  };

  const handleDeliveryOnlyToggle = (newDeliveryOnly) => {
    setDeliveryOnly(newDeliveryOnly);
    if (newDeliveryOnly) {
      const validIds = new Set(pending.filter(isDeliveryOrder).map(o => o.id));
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
        showToast("Could not create rider link: " + err.message, "error");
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
      if (showToast) showToast("Copy failed — select link manually", "warning");
    }
  };

  const handleShareTrip = async () => {
    if (!activeSessionUrl || isSavingTripPicture) return;
    // Copy the link first (still inside the tap), then use the same picture flow as Save PNG.
    navigator.clipboard?.writeText(activeSessionUrl).catch(() => {});
    setIsSavingTripPicture(true);
    try {
      await captureElementToPng(
        tripSheetId,
        `Delivery_Trip_${String(activeSession?.date || filterDate).replace(/[^a-zA-Z0-9_-]/g, "_")}.png`,
        {
          onSuccess: () => {
            if (showToast) showToast("Picture saved and link copied. Share the picture from Downloads, then paste the link.");
          },
          onError: (err) => {
            if (showToast) showToast("Save failed: " + err, "error");
          }
        }
      );
    } finally {
      setIsSavingTripPicture(false);
    }
  };

  const handleEndLiveSession = async () => {
    if (!activeSession || isEndingSession) return;
    setIsEndingSession(true);
    try {
      await endDeliverySession(activeSession.id);
      if (showToast) showToast("Live rider session closed");
    } catch (err) {
      if (showToast) showToast("Could not close session: " + err.message, "error");
    } finally {
      setIsEndingSession(false);
    }
  };

  return (
    <div className="delivery-grid">
      <div className="delivery-step-select">
        <div className="pane-header">
          <h4>1. Pending orders</h4>
          <input 
            type="date" 
            value={filterDate} 
            onChange={e => { setSelectedOrderIds([]); setFilterDate(e.target.value); }}
            className="date-input" 
          />
        </div>
        {localDeliveryEnabled && !isDemoMode && user && <DeliveryPushSetting key={user.uid} user={user} />}

        <div className="delivery-filter-tabs" role="group" aria-label="Filter orders by fulfillment type">
          <button
            type="button"
            className={`delivery-filter-tab ${deliveryOnly ? "active" : ""}`}
            aria-pressed={deliveryOnly}
            onClick={() => handleDeliveryOnlyToggle(true)}
          >
            Delivery Only
          </button>
          <button
            type="button"
            className={`delivery-filter-tab ${!deliveryOnly ? "active" : ""}`}
            aria-pressed={!deliveryOnly}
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

        {pending.length > 0 && (
          <div className="delivery-selection-toolbar">
            <button 
              type="button" 
              className="btn-select-all"
              onClick={handleToggleSelectAll}
              aria-pressed={allSelected}
            >
              <span className={`custom-checklist-box ${allSelected ? "checked" : someSelected ? "indeterminate" : ""}`}>
                {allSelected && <Check size={12} weight="bold" className="custom-check-icon" />}
                {someSelected && <Minus size={12} weight="bold" className="custom-check-icon" />}
              </span>
              <span>{allSelected ? "Deselect All" : "Select All Pending"}</span>
            </button>
            <span className="selection-count-badge">
              {selectedOrders.length} of {pending.length} selected
            </span>
          </div>
        )}

        <div className="order-selection-list">
          {pending.length === 0 ? (
            <div className="history-empty">
              {deliveryOnly
                ? `No pending deliveries on ${filterDate}.`
                : `No pending orders on ${filterDate}.`}
            </div>
          ) : (
            pending.map(o => {
              const isSelected = selectedOrderIds.includes(o.id);
              const noteValue =
                noteOverrides[o.id] !== undefined
                  ? noteOverrides[o.id]
                  : (o.delivery_notes || "");

              return (
                <div 
                  key={o.id} 
                  className={`order-sel-card ${isSelected ? 'active' : ''}`}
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
                      onClick={() => {
                        setSelectedOrderIds(ids => ids.filter(id => id !== o.id));
                        onToggleStatus(o.id, o.status, o.raw_date);
                      }}
                      title="Mark as Delivered"
                    >
                      Done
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
          {delivered.length > 0 && (
            <details className="completed-stops">
              <summary>Delivered ({delivered.length})</summary>
              {delivered.map(o => (
                <div key={o.id} className="completed-stop">
                  <div><strong>{o.customer_name || "Customer"}</strong><p>{o.address}</p></div>
                  <span>{formatPeso(o.total || 0)}</span>
                  <button type="button" className="btn-status-toggle"
                    aria-label={`Mark ${o.customer_name || "customer"} pending`}
                    onClick={() => {
                      setSelectedOrderIds(ids => ids.filter(id => id !== o.id));
                      onToggleStatus(o.id, o.status, o.raw_date);
                    }}>Undo</button>
                </div>
              ))}
            </details>
          )}
        </div>
      </div>

      <div className="delivery-step-preview">
        <div className="preview-top-bar">
          <h4>2. Manifest Preview</h4>
          {selectedOrders.length > 0 && (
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
                <span className="delivery-session-progress">
                  Remaining {formatPeso(amounts.remaining)} · Trip total {formatPeso(amounts.total)}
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
                className="receipt-channel-btn btn-share"
                onClick={handleShareTrip}
                disabled={isSavingTripPicture}
                title="Share the trip picture and rider link"
              >
                <ButtonIcon name="share" size={13} color="#0d9488" />
                <span>{isSavingTripPicture ? "Saving picture..." : "Share picture + link"}</span>
              </button>
            </div>

            {/* Off-screen sheet used only to make the trip picture. */}
            <div className="rider-trip-sheet-holder" aria-hidden="true">
              <div id={tripSheetId} className="manifest-sheet rider-trip-sheet">
                <div className="manifest-header">
                  <h2>{storeName.toUpperCase()}'S RIDER MANIFEST</h2>
                  <div className="manifest-meta">
                    <span>Date: {activeSession.date || filterDate}</span>
                    <span>Rider: {activeSession.rider_name || "_________________"}</span>
                  </div>
                </div>
                <table className="manifest-table">
                  <thead>
                    <tr>
                      <th>CUSTOMER</th>
                      <th>ADDRESS</th>
                      <th style={{ textAlign: "right" }}>AMOUNT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeStops.map((stop) => (
                      <tr key={stop.orderId}>
                        <td>
                          <div className="manifest-customer-cell">
                            <strong>{String(stop.customer_name || "Customer").toUpperCase()}</strong>
                            {stop.status === "Delivered" && <span className="rider-trip-sheet-done">DELIVERED</span>}
                          </div>
                        </td>
                        <td>
                          <div>{stop.address}</div>
                          {stop.delivery_notes && <div className="manifest-note-sub">Note: {stop.delivery_notes}</div>}
                        </td>
                        <td style={{ textAlign: "right", fontWeight: "800" }}>{formatPeso(stop.total || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="manifest-total-line">
                  TRIP TOTAL: {formatPeso(amounts.total)} · {activeStops.length} {activeStops.length === 1 ? "stop" : "stops"}
                </div>
              </div>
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
                    Select pending orders to build the rider manifest.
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
            MANIFEST TOTAL: {formatPeso(totalManifestAmount)}
          </div>
        </div>
      </div>
    </div>
  );
}

// Memoized: tabs stay mounted while hidden (TabPanel in App.jsx), so skip
// re-rendering when the register updates something this view doesn't use.
export default React.memo(DeliveryManifestView);
