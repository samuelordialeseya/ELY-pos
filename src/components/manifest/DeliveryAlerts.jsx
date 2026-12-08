import { useEffect, useState } from "react";
import { Bell, X } from "@phosphor-icons/react";
import { localDeliveryEnabled } from "../../firebaseClient";
import { deliveryAlertHash } from "../../services/deliveryNotificationEvent";
import { listenToDemoDeliveryAlerts } from "../../services/deliverySessionService";
import {
  getDeliveryPushKey, getDeliveryPushState, listenToDeliveryAlerts, pushSupportMessage, setDeliveryPush
} from "../../services/deliveryNotifications";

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
      {(!reason || enabled) && (
        <button type="button" onClick={toggle} disabled={busy || (!publicKey && !enabled)} aria-pressed={enabled}>
          {enabled ? "Turn off device alerts" :
            sessionId ? "Notify me about this trip" : "Enable delivery alerts on this device"}
        </button>
      )}
      <span role="status">{error || reason || (
        enabled ? "Device alerts are on." :
          publicKey === null ? "Device alerts are unavailable." : "Alerts can appear while the app is closed."
      )}</span>
    </div>
  );
}

export default function DeliveryAlerts({ user, sessionId, demo = false, onClosed }) {
  const [alerts, setAlerts] = useState([]);
  const [latest, setLatest] = useState(null);
  const [feedError, setFeedError] = useState(false);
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
      if (fresh.length) setLatest(fresh[0]);
      if (events.some((event) => event.type === "closed")) onClosed?.(true);
    };
    return demo
      ? listenToDemoDeliveryAlerts(sessionId, receive)
      : listenToDeliveryAlerts({ userId, sessionId }, receive, () => setFeedError(true));
  }, [demo, userId, sessionId, onClosed]);

  if (!demo && (!localDeliveryEnabled || (!sessionId && !userId))) return null;
  const href = (event) => deliveryAlertHash(event.sessionId, event.orderId, event.audience);
  return (
    <div className="delivery-alerts">
      <details>
        <summary><Bell size={16} aria-hidden="true" /> Delivery alerts</summary>
        {alerts.length ? (
          <ul>
            {alerts.map((event) => (
              <li key={event.id}>
                <a href={href(event)} onClick={() => setLatest(null)}>{event.body}</a>
              </li>
            ))}
          </ul>
        ) : <p>{feedError ? "Delivery alerts are unavailable." : "No delivery alerts yet."}</p>}
      </details>
      <div role="status">
        {latest && !pushEnabled && (
          <div className="delivery-alert-banner">
            <a href={href(latest)} onClick={() => setLatest(null)}>{latest.body}</a>
            <button type="button" aria-label="Dismiss delivery alert" onClick={() => setLatest(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
