import { collection, doc, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { auth, db, localDeliveryEnabled } from "../firebaseClient";

const api = "/api/delivery-notifications";
const ownerKey = "elypos_delivery_push_owner";

async function request(path, payload, user, retry = false) {
  const token = user ? await user.getIdToken() : null;
  const options = {
    method: payload ? "POST" : "GET",
    headers: {
      ...(payload ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: payload ? JSON.stringify(payload) : undefined
  };
  const send = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      return await fetch(`${api}/${path}`, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
  };
  const response = await send().catch((err) => {
    if (retry && navigator.onLine) return send();
    throw err;
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Delivery alerts are unavailable.");
  return result;
}

export async function mutateDelivery(action, data) {
  const user = action === "rider-status" ? null : auth.currentUser;
  const payload = { ...data, action, actionId: doc(collection(db, "delivery_notification_outbox")).id };
  return request("mutate", payload, user, true);
}

export function listenToDeliveryAlerts({ userId, sessionId }, onData, onError) {
  const feed = sessionId
    ? collection(db, "delivery_sessions", sessionId, "notifications")
    : collection(db, "delivery_pos_notifications", userId, "events");
  const alerts = query(feed, orderBy("createdAt", "desc"), limit(25));
  return onSnapshot(alerts, { includeMetadataChanges: true }, (snapshot) => {
    if (snapshot.metadata.fromCache) return;
    const records = snapshot.docs.map((doc) => doc.data());
    onData(records);
  }, onError);
}

export function pushSupportMessage() {
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (appleMobile && !window.matchMedia("(display-mode: standalone)").matches && !navigator.standalone) {
    return "Add this page to your Home Screen, then open it there to enable device alerts.";
  }
  if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window)
    || !("Notification" in window)) return "Device alerts are unavailable in this browser.";
  if (Notification.permission === "denied") return "Allow notifications in your device settings to enable alerts.";
  return "";
}

async function pushSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active) throw new Error("Open the local preview build to enable device alerts.");
  return { manager: registration.pushManager, subscription: await registration.pushManager.getSubscription() };
}

export async function getDeliveryPushState({ user, sessionId }) {
  if (pushSupportMessage()) return false;
  const { subscription } = await pushSubscription();
  if (!subscription) return false;
  const { enabled } = await request("subscription", {
    action: "status", audience: sessionId ? "rider" : "pos", sessionId, subscription
  }, user);
  return enabled;
}

export async function getDeliveryPushKey() {
  const { publicKey } = await request("config");
  return publicKey;
}

async function waitForBrowserPush(promise) {
  let timeout;
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error(
      "The browser could not connect to its push service. In-app alerts are still available."
    )), 12_000);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timeout);
  }
}

export async function setDeliveryPush({ user, sessionId, publicKey }, enable) {
  const audience = sessionId ? "rider" : "pos";
  if (enable && !publicKey) throw new Error("The local push sender needs VAPID keys.");
  if (enable && Notification.permission !== "granted" && await Notification.requestPermission() !== "granted") {
    throw new Error("Device notification permission was not granted.");
  }
  const { manager, subscription } = await waitForBrowserPush(pushSubscription());
  if (!enable && !subscription) {
    if (user) localStorage.removeItem(ownerKey);
    return false;
  }
  let current = subscription;
  if (enable) {
    const applicationServerKey = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
    const registeredKey = new Uint8Array(current?.options?.applicationServerKey || []);
    if (current && registeredKey.length && (
      registeredKey.length !== applicationServerKey.length ||
      registeredKey.some((byte, index) => byte !== applicationServerKey[index])
    )) {
      await waitForBrowserPush(current.unsubscribe());
      current = null;
    }
    if (!current) current = await waitForBrowserPush(
      manager.subscribe({ userVisibleOnly: true, applicationServerKey })
    );
  }
  const { enabled } = await request("subscription", {
    action: enable ? "enable" : "disable", audience, sessionId, subscription: current
  }, user);
  if (user) {
    if (enabled) localStorage.setItem(ownerKey, user.uid);
    else localStorage.removeItem(ownerKey);
  }
  const event = new Event("delivery-push-setting");
  window.dispatchEvent(event);
  return enabled;
}

export async function detachDeliveryPush(user) {
  if (!localDeliveryEnabled || !("serviceWorker" in navigator) || !localStorage.getItem(ownerKey)) return;
  try {
    if (user && localStorage.getItem(ownerKey) === user.uid) {
      try {
        await setDeliveryPush({ user }, false);
        return;
      } catch {
        // Revoking the browser endpoint also works when the backend is unreachable.
      }
    }
    const { subscription } = await waitForBrowserPush(pushSubscription());
    if (subscription) await waitForBrowserPush(subscription.unsubscribe());
    localStorage.removeItem(ownerKey);
  } catch {
    // The service worker can be unavailable during sign-out.
  }
}

export function reconcileDeliveryPushOwner(user) {
  const previous = localStorage.getItem(ownerKey);
  if (previous && previous !== user?.uid) return detachDeliveryPush();
}
