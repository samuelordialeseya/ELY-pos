import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import * as webPush from "web-push";
import { changeDeliverySession, deliveryAlertHash, deliveryPushBody } from "../src/services/deliveryNotificationEvent.js";

const projectId = "demo-ely-delivery";
for (const [name, value] of Object.entries({
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8185",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9195"
})) {
  if (process.env[name] && process.env[name] !== value) throw new Error(`Unexpected ${name}`);
  process.env[name] = value;
}

const app = initializeApp({ projectId });
const db = getFirestore(app);
const outbox = db.collection("delivery_notification_outbox");
const subscriptions = db.collection("delivery_push_subscriptions");
const publicKey = process.env.DELIVERY_VAPID_PUBLIC_KEY;
const privateKey = process.env.DELIVERY_VAPID_PRIVATE_KEY;
if (publicKey && privateKey) {
  webPush.setVapidDetails("mailto:local-dev@example.com", publicKey, privateKey);
}

const idPattern = /^[\w-]{1,128}$/;
const actionIdPattern = /^(?:[a-zA-Z0-9]{20}|[a-f0-9-]{36})$/;
const pushHosts = new Set([
  "fcm.googleapis.com", "updates.push.services.mozilla.com",
  "web.push.apple.com"
]);

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function readJson(request) {
  if (request.headers["content-type"]?.split(";")[0] !== "application/json") {
    fail(415, "Expected a JSON request.");
  }
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 16_384) fail(413, "Request is too large.");
  }
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") throw new Error();
    return data;
  } catch {
    fail(400, "Invalid request.");
  }
}

async function owner(request) {
  const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) fail(401, "Sign in to manage POS alerts.");
  try {
    return (await getAuth(app).verifyIdToken(token)).uid;
  } catch {
    fail(401, "Please sign in again.");
  }
}

function sessionRef(id) {
  if (!idPattern.test(id || "")) fail(400, "Invalid trip link.");
  return db.collection("delivery_sessions").doc(id);
}

function requireTrip(snapshot, uid) {
  if (!snapshot.exists || (uid && snapshot.get("owner_uid") !== uid)) {
    fail(404, "Delivery trip unavailable.");
  }
  return snapshot.data();
}

async function mutate(request, input) {
  const { action, actionId, sessionId, orderId, status, details } = input;
  if (!["rider-status", "pos-status", "details", "close"].includes(action)
    || !actionIdPattern.test(actionId || "")) fail(400, "Invalid delivery action.");
  if (action !== "close" && !idPattern.test(orderId || "")) fail(400, "Invalid delivery stop.");
  if (action.endsWith("-status") && !["Delivered", "Pending"].includes(status)) {
    fail(400, "Invalid delivery status.");
  }
  const audience = action === "rider-status" ? "pos" : "rider";
  const uid = audience === "rider" ? await owner(request) : null;
  const ref = sessionRef(sessionId);
  const eventRef = outbox.doc(`${sessionId}_${actionId}`);
  await db.runTransaction(async (tx) => {
    const session = requireTrip(await tx.get(ref), uid);
    if ((await tx.get(eventRef)).exists) return;
    if (session.status !== "active" || session.expires_at_ms <= Date.now()) {
      if (action === "close" && session.status === "completed") return;
      fail(409, "This delivery trip is closed or expired.");
    }
    const patch = { orderId, status };
    for (const field of ["customer_name", "address", "delivery_notes"]) {
      const value = details?.[field];
      if (action === "details" && typeof value === "string") {
        if (value.length > 4000) fail(400, "Delivery details are too long.");
        patch[field] = value;
      }
    }
    const change = changeDeliverySession(session, action, patch);
    if (!change) {
      tx.create(eventRef, { noChange: true });
      return;
    }
    const event = { ...change.event, id: eventRef.id, sessionId, audience };
    const feed = audience === "pos"
      ? db.collection("delivery_pos_notifications").doc(session.owner_uid).collection("events")
      : ref.collection("notifications");
    tx.update(ref, { ...change.patch, managed_notifications: true, updated_at: FieldValue.serverTimestamp() });
    tx.create(feed.doc(event.id), event);
    tx.create(eventRef, {
      event,
      recipient: audience === "pos" ? `pos:${session.owner_uid}` : `rider:${sessionId}`,
      nextAttempt: event.createdAt,
      expiresAt: session.expires_at_ms,
      delivered: [],
      attempts: 0
    });
  });
}

function validatedSubscription(subscription) {
  let endpoint;
  try {
    endpoint = new URL(subscription?.endpoint);
  } catch {
    fail(400, "Invalid push subscription.");
  }
  const { p256dh, auth } = subscription.keys || {};
  if (endpoint.protocol !== "https:" || endpoint.port || endpoint.username || endpoint.password
    || !(pushHosts.has(endpoint.hostname) || endpoint.hostname.endsWith(".notify.windows.com"))
    || endpoint.href.length > 4096
    || !/^[\w-]{87}$/.test(p256dh || "") || !/^[\w-]{22}$/.test(auth || "")) {
    fail(400, "This browser push subscription is unsupported.");
  }
  return { endpoint: endpoint.href, keys: { p256dh, auth } };
}

async function subscriptionAction(request, input) {
  if (!publicKey || !privateKey) fail(503, "Device push is unavailable.");
  const { action, audience, sessionId } = input;
  if (!["pos", "rider"].includes(audience) || !["enable", "disable", "status"].includes(action)) {
    fail(400, "Invalid notification setting.");
  }
  const subscription = validatedSubscription(input.subscription);
  const uid = audience === "pos" ? await owner(request) : null;
  const recipient = uid ? `pos:${uid}` : `rider:${sessionRef(sessionId).id}`;
  const hash = createHash("sha256").update(`${recipient}\n${subscription.endpoint}`).digest("hex");
  const ref = subscriptions.doc(hash);
  if (action === "disable") {
    await ref.delete();
    return { enabled: false };
  }
  if (action === "status") return { enabled: (await ref.get()).exists };
  await db.runTransaction(async (tx) => {
    const now = Date.now();
    let expiresAt = null;
    if (!uid) {
      const trip = requireTrip(await tx.get(sessionRef(sessionId)));
      if (trip.status !== "active" || trip.expires_at_ms <= now) fail(409, "This delivery trip has ended.");
      expiresAt = trip.expires_at_ms;
    }
    const existing = await tx.get(ref);
    tx.set(ref, { recipient, subscription, expiresAt, enabledAt: existing.get("enabledAt") ?? now });
  });
  return { enabled: true };
}

async function deliverQueued({ now = Date.now() } = {}) {
  const pending = await outbox.where("nextAttempt", "<=", now).orderBy("nextAttempt").limit(25).get();
  for (const job of pending.docs) {
    const { event, recipient, expiresAt, delivered, attempts } = job.data();
    const isClosure = event.type === "closed";
    const deadline = Math.min(expiresAt, event.createdAt + 15 * 60_000);
    if (now >= deadline || (!publicKey && !isClosure)) {
      await job.ref.update({ nextAttempt: FieldValue.delete() });
      continue;
    }
    const devices = await subscriptions.where("recipient", "==", recipient).get();
    let retry = false;
    for (const device of devices.docs) {
      const settings = device.data();
      if (settings.enabledAt > event.createdAt || (settings.expiresAt && settings.expiresAt <= now)
        || delivered.includes(device.id)) continue;
      if (!isClosure && event.audience === "rider") {
        const session = await sessionRef(event.sessionId).get();
        if (session.get("status") !== "active") break;
      }
      try {
        await webPush.sendNotification(settings.subscription, JSON.stringify({
          id: event.id,
          body: deliveryPushBody(event.type),
          hash: deliveryAlertHash(event.sessionId, event.orderId, event.audience)
        }), {
          TTL: Math.max(0, Math.floor((deadline - Date.now()) / 1000)),
          topic: createHash("sha256").update(event.id).digest("hex").slice(0, 32),
          timeout: 5000
        });
        await job.ref.update({ delivered: FieldValue.arrayUnion(device.id) });
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) await device.ref.delete();
        else retry = true;
      }
    }
    if (retry && attempts < 5) {
      await job.ref.update({ attempts: attempts + 1, nextAttempt: now + 5000 * 2 ** attempts });
    } else {
      if (isClosure) await Promise.all(devices.docs.map((device) => device.ref.delete()));
      await job.ref.update({ nextAttempt: FieldValue.delete() });
    }
  }
  const expired = await subscriptions.where("expiresAt", "<=", now).limit(100).get();
  await Promise.all(expired.docs.filter((device) => device.get("expiresAt") !== null)
    .map((device) => device.ref.delete()));
}

let running = false;
setInterval(async () => {
  if (running) return;
  running = true;
  try {
    await deliverQueued();
  } catch (error) {
    console.warn("Delivery queue unavailable:", error.code || error.name);
  } finally {
    running = false;
  }
}, 3000).unref();

createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  const manifest = path.match(/^\/api\/delivery-notifications\/rider\/([\w-]+)\.webmanifest$/);
  let result;
  try {
    if (request.method === "GET" && manifest) {
      const id = manifest[1];
      result = {
        name: "ELY.pos Rider", short_name: "ELY Rider", display: "standalone",
        id: `/rider/${id}`, start_url: `/#delivery/${id}`, scope: "/",
        icons: [192, 512].map((size) => ({
          src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png"
        }))
      };
    } else if (request.method === "GET" && path === "/api/delivery-notifications/config") {
      result = { publicKey: privateKey ? publicKey : null };
    } else if (request.method === "POST" && path === "/api/delivery-notifications/mutate") {
      await mutate(request, await readJson(request));
      result = { ok: true };
    } else if (request.method === "POST" && path === "/api/delivery-notifications/subscription") {
      result = await subscriptionAction(request, await readJson(request));
    } else {
      fail(404, "Endpoint unavailable.");
    }
    response.writeHead(200, {
      "Content-Type": manifest ? "application/manifest+json" : "application/json",
      "Cache-Control": "no-store"
    });
    response.end(JSON.stringify(result));
  } catch (error) {
    if (!error.status) console.warn("Delivery request failed:", error.code || error.name);
    response.writeHead(error.status || 503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify({ error: error.status ? error.message : "Delivery service is unavailable. Try again." }));
  }
}).listen(5191, "127.0.0.1", () => console.log("Local delivery notifications listening on port 5191."));
