import { useEffect, useId, useRef, useState } from "react";
import { ArrowClockwise, ArrowRight, Bell, BellRinging, CheckCircle, PencilSimple, Truck, X } from "@phosphor-icons/react";
import { localDeliveryEnabled } from "../../firebaseClient";
import { deliveryAlertHash } from "../../services/deliveryNotificationEvent";
import { listenToDemoDeliveryAlerts } from "../../services/deliverySessionService";
import {
  getDeliveryPushKey, getDeliveryPushState, listenToDeliveryAlerts, pushSupportMessage, setDeliveryPush
} from "../../services/deliveryNotifications";

const alertIcons = {
  "all-delivered": CheckCircle,
  delivered: CheckCircle,
  pending: ArrowClockwise,
  edited: PencilSimple,
  closed: Truck
};
const alertTime = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
});

function AlertIcon({ type }) {
  const Icon = alertIcons[type] || Bell;
  return <span className="delivery-alert-icon" data-type={type}><Icon size={18} weight="bold" aria-hidden="true" /></span>;
}

function usePushState(user, sessionId, demo) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!localDeliveryEnabled || demo || (!user && !sessionId)) return;
    let active = true;
    const refresh = () => getDeliveryPushState({ user, sessionId })
      .then((value) => { if (active) setEnabled(value); })
      .catch(() => { if (active) setEnabled(false); });
    refresh();
    window.addEventListener("delivery-push-setting", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("delivery-push-setting", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [user, sessionId, demo]);
  return enabled;
}

export function DeliveryPushSetting({ user, sessionId }) {
  const enabled = usePushState(user, sessionId, false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [publicKey, setPublicKey] = useState(undefined);
  const reason = pushSupportMessage();

  useEffect(() => {
    if (reason) return;
    let live = true;
    getDeliveryPushKey().then(
      (key) => { if (live) setPublicKey(key || null); },
      () => { if (live) setPublicKey(null); }
    );
    return () => { live = false; };
  }, [reason]);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await setDeliveryPush({ user, sessionId, publicKey }, !enabled);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="delivery-alert-setting">
      <span className="delivery-alert-icon"><BellRinging size={18} aria-hidden="true" /></span>
      <div className="delivery-alert-setting-copy">
        <strong>Device alerts</strong>
        <span role="status">{error || reason || (
          enabled ? "Device alerts are on." :
            publicKey === null ? "Device alerts are unavailable." : "Receive delivery updates while the app is closed."
        )}</span>
      </div>
      {(!reason || enabled) && (
        <button type="button" onClick={toggle} disabled={busy || (!publicKey && !enabled)} aria-pressed={enabled}>
          {busy ? "Updating…" : enabled ? "Turn off" : "Enable alerts"}
        </button>
      )}
    </div>
  );
}

export default function DeliveryAlerts({ user, sessionId, demo = false, onClosed }) {
  const [alerts, setAlerts] = useState([]);
  const [latest, setLatest] = useState(null);
  const [feedError, setFeedError] = useState(false);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const root = useRef(null);
  const trigger = useRef(null);
  const panelId = useId();
  const pushEnabled = usePushState(user, sessionId, demo);
  const userId = user?.uid;

  useEffect(() => {
    if (!demo && (!localDeliveryEnabled || (!sessionId && !userId))) return;
    const started = Date.now();
    const seen = new Set();
    const receive = (events) => {
      const fresh = events.filter((event) => event.createdAt > started && !seen.has(event.id));
      events.forEach((event) => seen.add(event.id));
      setAlerts(events);
      setFeedError(false);
      if (fresh.length) {
        setLatest(fresh[0]);
        setUnread((total) => total + fresh.length);
      }
      if (events.some((event) => event.type === "closed")) onClosed?.(true);
    };
    return demo
      ? listenToDemoDeliveryAlerts(sessionId, receive)
      : listenToDeliveryAlerts({ userId, sessionId }, receive, () => setFeedError(true));
  }, [demo, userId, sessionId, onClosed]);

  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) {
        setOpen(false);
        setUnread(0);
        setLatest(null);
      }
    };
    const escape = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      setUnread(0);
      setLatest(null);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!demo && (!localDeliveryEnabled || (!sessionId && !userId))) return null;
  const href = (event) => deliveryAlertHash(event.sessionId, event.orderId, event.audience);

  function closePanel(restoreFocus = false) {
    setOpen(false);
    setUnread(0);
    setLatest(null);
    if (restoreFocus) trigger.current?.focus();
  }

  return (
    <div className="delivery-alerts" ref={root}>
      <button
        ref={trigger}
        className="delivery-alert-trigger"
        type="button"
        title="Delivery alerts"
        aria-label={unread && !open ? `Delivery alerts, ${unread} new` : "Delivery alerts"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen(!open);
          setUnread(0);
          setLatest(null);
        }}
      >
        <Bell size={21} weight={open || unread ? "fill" : "regular"} aria-hidden="true" />
        {unread > 0 && !open && <span className="delivery-alert-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <section className="delivery-alert-panel" id={panelId} aria-labelledby={`${panelId}-title`}>
          <header className="delivery-alert-panel-header">
            <h2 id={`${panelId}-title`}>Delivery alerts</h2>
            <button type="button" className="delivery-alert-dismiss" aria-label="Close delivery alerts" onClick={() => closePanel(true)}>
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          {alerts.length ? (
            <ul className="delivery-alert-list">
              {alerts.map((event) => (
                <li key={event.id}>
                  <a href={href(event)} onClick={() => closePanel(true)}>
                    <AlertIcon type={event.type} />
                    <span className="delivery-alert-row-copy">
                      <strong>{event.body}</strong>
                      <time dateTime={new Date(event.createdAt).toISOString()}>{alertTime.format(event.createdAt)}</time>
                    </span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <div className="delivery-alert-empty">
              <AlertIcon />
              <strong>{feedError ? "Delivery alerts are unavailable" : "No delivery alerts yet"}</strong>
              {!feedError && <p>{sessionId ? "Trip updates from the store will appear here." : "Rider updates will appear here as deliveries progress."}</p>}
            </div>
          )}
        </section>
      )}
      <div role="status">
        {latest && !pushEnabled && !open && (
          <div className="delivery-alert-banner">
            <a href={href(latest)} onClick={() => { setLatest(null); setUnread(0); }}>
              <AlertIcon type={latest.type} />
              <strong>{latest.body}</strong>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
            <button type="button" className="delivery-alert-dismiss" aria-label="Dismiss delivery alert" onClick={() => setLatest(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
