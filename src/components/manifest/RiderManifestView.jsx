import React, { useState, useEffect } from "react";
import {
  Truck,
  CheckCircle,
  CaretDown,
  CaretUp,
  MapPin,
  Note,
  WifiSlash,
  Clock,
  Package
} from "@phosphor-icons/react";
import {
  listenToDeliverySession,
  updateSessionStopStatus,
  formatDeliveryAddress,
  isDemoSessionId
} from "../../services/deliverySessionService";
import { deliveryAmounts } from "../../services/deliveryStopStatus";
import { formatPeso } from "../../utils/themeUtils";
import { localDeliveryEnabled } from "../../firebaseClient";
import DeliveryAlerts, { DeliveryPushSetting } from "./DeliveryAlerts";

const FLAG_LABELS = {
  fragile: "🥚 Fragile",
  cold: "🧊 Keep Cold",
  bulky: "📦 Bulky",
  care: "⚠️ Handle Care"
};

/**
 * Standalone mobile-first Live Rider Manifest view accessed via `/#delivery/<sessionId>`.
 * Requires no login; syncs stop completion directly with the store POS in real time.
 */
export default function RiderManifestView({ sessionId, targetOrderId }) {
  const [closed, setClosed] = useState(false);
  const demo = isDemoSessionId(sessionId);
  useEffect(() => {
    if (!localDeliveryEnabled || demo) return;
    const manifest = document.querySelector('link[rel="manifest"]');
    if (!manifest) return;
    const href = manifest.getAttribute("href");
    manifest.href = `/api/delivery-notifications/rider/${encodeURIComponent(sessionId)}.webmanifest`;
    return () => manifest.setAttribute("href", href);
  }, [sessionId, demo]);

  return (
    <div className="rider-page">
      <div className="rider-container">
        <RiderTrip sessionId={sessionId} targetOrderId={targetOrderId} closed={closed} setClosed={setClosed} demo={demo} />
      </div>
    </div>
  );
}

function RiderTrip({ sessionId, targetOrderId, closed, setClosed, demo }) {
  const [session, setSession] = useState(undefined);
  const [errorMsg, setErrorMsg] = useState("");
  const [expandedOrderIds, setExpandedOrderIds] = useState({});
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const targetExists = session?.stops?.some((stop) => stop.orderId === targetOrderId);

  useEffect(() => {
    if (targetExists) document.getElementById(`rider-order-${targetOrderId}`)?.scrollIntoView({ block: "center" });
  }, [targetOrderId, targetExists]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    let expiryTimer;
    const unsub = listenToDeliverySession(
      sessionId,
      (data) => {
        clearTimeout(expiryTimer);
        if (data) {
          const expiry = data.expires_at?.toMillis() ?? data.expires_at_ms;
          expiryTimer = setTimeout(() => setClosed(true), Math.max(0, expiry - Date.now()));
        }
        setSession(data);
        setErrorMsg("");
      },
      (err) => {
        clearTimeout(expiryTimer);
        setSession(null);
        setErrorMsg(
          err?.code === "permission-denied"
            ? "This delivery link has expired or is no longer active."
            : "Unable to load delivery manifest. Please check your connection."
        );
      },
      { rider: true }
    );
    return () => { clearTimeout(expiryTimer); unsub(); };
  }, [sessionId, setClosed]);

  const toggleExpanded = (orderId) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId]
    }));
  };

  const handleToggleDelivered = async (stop) => {
    if (!stop || updatingOrderId) return;
    setActionError("");
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setActionError("You are offline. Reconnect briefly to mark deliveries synced.");
      return;
    }
    const nextStatus = stop.status === "Delivered" ? "Pending" : "Delivered";
    setUpdatingOrderId(stop.orderId);
    try {
      await updateSessionStopStatus(sessionId, stop.orderId, nextStatus);
    } catch (err) {
      setActionError(err?.message || "Could not update delivery status. Try again.");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  if (session === undefined) {
    return (
      <div className="rider-state-card">
        <Truck size={36} weight="duotone" className="rider-state-icon" />
        <h2>Loading Delivery Trip…</h2>
        <p>{isOnline ? "Fetching your live stop list and notes." : "Reconnect to check this delivery link."}</p>
      </div>
    );
  }

  if (closed || !session || session.status !== "active") {
    return (
      <div className="rider-state-card">
        <Clock size={36} weight="duotone" className="rider-state-icon" />
        <h2>{closed ? "Trip ended" : "Delivery Link Unavailable"}</h2>
        <p>
          {closed ? "This delivery trip is complete." : errorMsg ||
            "This delivery link was not found or has already expired."}
        </p>
      </div>
    );
  }

  const stops = Array.isArray(session.stops) ? session.stops : [];
  const totalStops = stops.length;
  const deliveredStops = stops.filter((s) => s.status === "Delivered").length;
  const progressPct = totalStops > 0 ? Math.round((deliveredStops / totalStops) * 100) : 0;
  const amounts = deliveryAmounts(stops);

  return (
    <>
        <div className="rider-alert-anchor">
          <DeliveryAlerts sessionId={sessionId} demo={demo} onClosed={setClosed} />
        </div>
        <header className="rider-header-card">
          <div className="rider-header-top">
            <div className="rider-store-badge">
              <Truck size={18} weight="bold" />
              <span>{session.store_name || "Store"} Delivery</span>
            </div>
            <span className="rider-date-chip">{session.date || "Today"}</span>
          </div>

          <h1 className="rider-title">
            {session.rider_name ? `Rider: ${session.rider_name}` : "Live Delivery Manifest"}
          </h1>
          {localDeliveryEnabled && !demo && <DeliveryPushSetting sessionId={sessionId} />}

          <div className="rider-progress-block">
            <div className="rider-progress-meta">
              <span>
                <strong>{deliveredStops}</strong> of <strong>{totalStops}</strong> stops delivered
              </span>
              <span className="rider-total-collectible">
                Remaining: {formatPeso(amounts.remaining)}<br />Trip total: {formatPeso(amounts.total)}
              </span>
            </div>
            <div className="rider-progress-track" aria-hidden="true">
              <div
                className={`rider-progress-fill ${deliveredStops === totalStops && totalStops > 0 ? "all-done" : ""}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {!isOnline && (
            <div className="rider-banner-offline">
              <WifiSlash size={16} weight="bold" />
              <span>No signal · Cached list visible; reconnect to tick stops</span>
            </div>
          )}

          {actionError && (
            <div className="rider-banner-error" role="alert">
              {actionError}
            </div>
          )}
        </header>

        <section className="rider-stops-list" aria-label="Delivery stops">
          {stops.length === 0 ? (
            <div className="rider-state-card">
              <p>No stops assigned to this delivery trip.</p>
            </div>
          ) : (
            stops.map((stop, idx) => {
              const isDelivered = stop.status === "Delivered";
              const isExpanded = Boolean(expandedOrderIds[stop.orderId]);
              const isUpdating = updatingOrderId === stop.orderId;
              const formattedAddr = formatDeliveryAddress(stop.address);
              const items = Array.isArray(stop.items) ? stop.items : [];
              const flags = [...new Set(items.map((it) => it.special_flag).filter(Boolean))];
              const mapsQuery = stop.address && !/walk[- ]?in/i.test(stop.address)
                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formattedAddr)}`
                : "";

              return (
                <article
                  key={stop.orderId}
                  id={`rider-order-${stop.orderId}`}
                  data-alert-target={targetOrderId === stop.orderId || undefined}
                  className={`rider-stop-card ${isDelivered ? "is-delivered" : ""}`}
                >
                  <div className="rider-stop-top">
                    <div className="rider-stop-index">#{idx + 1}</div>
                    <div className="rider-stop-main">
                      <div className="rider-stop-name-row">
                        <h2 className="rider-customer-name">{stop.customer_name || "Customer"}</h2>
                        <span className="rider-stop-amount">{formatPeso(stop.total || 0)}</span>
                      </div>
                      <p className="rider-stop-address">
                        <MapPin size={14} weight="bold" className="rider-inline-icon" />
                        <span>{formattedAddr}</span>
                      </p>

                      {flags.length > 0 && (
                        <div className="rider-flags-row">
                          {flags.map((flagKey) => (
                            <span key={flagKey} className={`manifest-flag-pill flag-${flagKey}`}>
                              {FLAG_LABELS[flagKey] || flagKey}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {stop.delivery_notes && !isExpanded && (
                    <div className="rider-note-preview">
                      <Note size={14} weight="bold" />
                      <span>{stop.delivery_notes}</span>
                    </div>
                  )}

                  <div className="rider-stop-actions">
                    <button
                      type="button"
                      className="rider-dropdown-btn"
                      onClick={() => toggleExpanded(stop.orderId)}
                      aria-expanded={isExpanded}
                    >
                      <Package size={15} weight="bold" />
                      <span>
                        {isExpanded ? "Hide Details" : `Contents (${items.length})${stop.delivery_notes ? " · Note" : ""}`}
                      </span>
                      {isExpanded ? <CaretUp size={14} weight="bold" /> : <CaretDown size={14} weight="bold" />}
                    </button>

                    <button
                      type="button"
                      disabled={isUpdating}
                      className={`rider-delivered-btn ${isDelivered ? "checked" : ""}`}
                      onClick={() => handleToggleDelivered(stop)}
                      aria-pressed={isDelivered}
                    >
                      <CheckCircle size={18} weight={isDelivered ? "fill" : "bold"} />
                      <span>
                        {isUpdating
                          ? "Saving..."
                          : isDelivered
                            ? "Delivered"
                            : "Mark Delivered"}
                      </span>
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="rider-stop-dropdown">
                      {stop.delivery_notes ? (
                        <div className="rider-notes-box">
                          <div className="rider-notes-label">
                            <Note size={14} weight="bold" />
                            <span>Address Notes / Landmarks</span>
                          </div>
                          <p className="rider-notes-text">{stop.delivery_notes}</p>
                        </div>
                      ) : (
                        <p className="rider-notes-empty">No extra address notes for this stop.</p>
                      )}

                      <div className="rider-items-box">
                        <div className="rider-items-header">Order Contents</div>
                        <ul className="rider-items-list">
                          {items.map((it, itemIdx) => (
                            <li key={`${stop.orderId}-it-${itemIdx}`} className="rider-item-row">
                              <span className="rider-item-qty">
                                {it.quantity} {it.unit}
                              </span>
                              <span className="rider-item-name">
                                {it.name}
                                {it.special_flag && (
                                  <span className={`manifest-item-flag flag-${it.special_flag}`}>
                                    {FLAG_LABELS[it.special_flag] || it.special_flag}
                                  </span>
                                )}
                              </span>
                              <span className="rider-item-sub">{formatPeso(it.subtotal || 0)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {mapsQuery && (
                        <a
                          href={mapsQuery}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rider-maps-link"
                        >
                          <MapPin size={14} weight="bold" />
                          <span>Open Address in Google Maps</span>
                        </a>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
    </>
  );
}
