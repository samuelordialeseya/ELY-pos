import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { disableNetwork, enableNetwork, doc, getDoc, setDoc } from "firebase/firestore";
import { beforeAll, afterAll, it, expect, vi } from "vitest";

const state = vi.hoisted(() => ({ db: null }));
vi.mock("../src/firebaseClient.js", () => ({ get db() { return state.db; } }));
import { createOrderAtomic, undoOrderAtomic, fetchOrdersByDate, fetchOrdersByDateRange, listenToActiveOrders } from "../src/services/orderService.js";
import { getLocalDateKey } from "../src/data/demoSeed.js";
import { computeDailyClosing, readPastClosing } from "../src/services/statsService.js";

import { savePreOrderRecord, markPreOrderFulfilled, reopenPreOrderRecord, buildBuyingSummary } from "../src/services/preOrderService.js";

const user = { uid: "store-owner", email: "samuelordialesyt@gmail.com" };
const day = "2026-12-10";
let env;
let owner;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-ely-rules",
    firestore: { rules: readFileSync("firestore.rules", "utf8") }
  });
  await env.clearFirestore();
  owner = env.authenticatedContext(user.uid, { email: user.email, email_verified: true }).firestore();
  vi.stubGlobal("navigator", { onLine: true });
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await env?.cleanup();
});

it("requires the verified store identity for every legacy path including nested pre-orders", async () => {
  const unverified = env.authenticatedContext(user.uid, { email: user.email, email_verified: false }).firestore();
  const other = env.authenticatedContext("other", { email: "other@example.test", email_verified: true }).firestore();
  for (const path of ["products/p", "orders/o", "daily_stats/day", "app_settings/config", "app_settings/pre_orders/items/p"]) {
    await assertSucceeds(setDoc(doc(owner, path), { test: true }));
    await assertSucceeds(getDoc(doc(owner, path)));
    for (const db of [unverified, other]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), { test: false }));
    }
  }
});

it("preserves existing totals through checkout and undo and isolates both history caches", async () => {
  state.db = owner;
  const stats = doc(owner, "daily_stats", day);
  const settings = doc(owner, "app_settings/global");
  const original = { date: day, revenue: 500, orders_count: 4, items_sold: 8 };
  await setDoc(stats, original);
  await setDoc(settings, { customer_count: 5, store_name: "Test" });
  await setDoc(doc(owner, "orders/legacy"), { raw_date: day, total: 500 });
  const sale = { raw_date: day, total: 123.25, items: [{ quantity: 1.25 }, { quantity: 2 }] };
  const readHistory = async (account, root, count) => {
    expect(await fetchOrdersByDate(account, root, day)).toHaveLength(count);
    expect(await fetchOrdersByDateRange(account, root, day, day)).toHaveLength(count);
  };
  await readHistory(user, true, 1);
  const id = await createOrderAtomic(user, true, sale);
  await readHistory(user, true, 2);
  expect((await getDoc(stats)).data()).toMatchObject({ revenue: 623.25, orders_count: 5, items_sold: 11.25 });
  expect((await getDoc(settings)).data().customer_count).toBe(6);
  state.db = env.authenticatedContext("other").firestore();
  await setDoc(doc(state.db, "users/other/orders/private"), { raw_date: day, total: 10 });
  await readHistory({ uid: "other" }, false, 1);
  state.db = owner;
  await readHistory(user, true, 2);
  await undoOrderAtomic(user, true, id, sale);
  await readHistory(user, true, 1);
  expect((await getDoc(stats)).data()).toMatchObject(original);
  expect((await getDoc(settings)).data()).toEqual({ customer_count: 5, store_name: "Test" });
  expect((await getDoc(doc(owner, "orders", id))).exists()).toBe(false);
  await expect(undoOrderAtomic(user, true, id, sale)).rejects.toMatchObject({ code: "permission-denied" });
  expect((await getDoc(stats)).data()).toMatchObject(original);
});

it.each([true, false])("allows one competing checkout and rolls back all linked records (legacy %s)", async (root) => {
  const account = root ? user : { uid: "second-store" };
  const db = root ? owner : env.authenticatedContext(account.uid).firestore();
  state.db = db;
  const prefix = root ? "" : "users/second-store/";
  const preId = await savePreOrderRecord(account, root, { customer_name: "Test" });
  const ref = doc(db, root ? "app_settings/pre_orders/items" : prefix + "pre_orders", preId);
  const sale = { pre_order_id: preId, raw_date: "2026-12-11", total: 60, items: [{ quantity: 1.5 }] };
  const stats = doc(db, prefix + "daily_stats", sale.raw_date);
  const settings = doc(db, prefix + "app_settings/global");
  const before = (await getDoc(settings)).data()?.customer_count ?? 0;
  const submit = () => createOrderAtomic(account, root, sale);
  const results = await Promise.allSettled([submit(), submit()]);
  expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
  const id = results.find((result) => result.status === "fulfilled").value;
  await savePreOrderRecord(account, root, { customer_name: "Stale edit", status: "pending" }, preId);
  expect((await getDoc(ref)).data()).toMatchObject({ status: "fulfilled", fulfilled_order_id: id });
  expect((await getDoc(stats)).data()).toMatchObject({ orders_count: 1, revenue: 60 });
  expect((await getDoc(settings)).data().customer_count).toBe(before + 1);
  await undoOrderAtomic(account, root, id, { ...sale, pre_order_id: null, preOrder: { id: preId } });
  expect((await getDoc(ref)).data()).toMatchObject({ status: "pending", fulfilled_order_id: null });
  expect((await getDoc(stats)).data()).toMatchObject({ orders_count: 0, revenue: 0 });
  expect((await getDoc(settings)).data().customer_count).toBe(before);
  const next = await submit();
  await reopenPreOrderRecord(account, root, preId);
  const latest = await submit();
  await expect(undoOrderAtomic(account, root, next, sale)).rejects.toMatchObject({ code: "permission-denied" });
  expect((await getDoc(ref)).data().fulfilled_order_id).toBe(latest);
  expect((await getDoc(stats)).data().orders_count).toBe(2);
});

it("reconnects once, rejects a missing pre-order and queues undo without a second sale", async () => {
  state.db = owner;
  const sale = { raw_date: "2026-12-12", total: 75, items: [{ quantity: 2 }] };
  const stats = doc(owner, "daily_stats", sale.raw_date);
  const queued = [];
  const track = (commit) => queued.push(commit.then(() => "ok", () => "failed"));
  async function offline(run) {
    await disableNetwork(owner);
    navigator.onLine = false;
    try { return await run(); }
    finally {
      navigator.onLine = true;
      await enableNetwork(owner);
    }
  }
  const id = await offline(async () => {
    const saved = await createOrderAtomic(user, true, sale, track);
    await createOrderAtomic(user, true, { ...sale, pre_order_id: "missing" }, track);
    return saved;
  });
  expect(await Promise.all(queued)).toEqual(["ok", "failed"]);
  expect((await getDoc(stats)).data()).toMatchObject({ orders_count: 1, revenue: 75 });
  await offline(() => undoOrderAtomic(user, true, id, sale, track));
  expect(await queued[2]).toBe("ok");
  expect((await getDoc(stats)).data()).toMatchObject({ orders_count: 0, revenue: 0 });
  expect((await getDoc(doc(owner, "orders", id))).exists()).toBe(false);
});

it("closes the selected day across fulfillment types and labels an offline result as provisional", async () => {
  const account = { uid: "closing" };
  const db = env.authenticatedContext(account.uid).firestore();
  state.db = db;
  const orders = [
    { raw_date: day, total: 913, order_type: "pos" },
    { raw_date: day, total: 982, order_type: "delivery" },
    { raw_date: "2026-12-09", total: 100, order_type: "pos" }
  ];
  for (const [i, order] of orders.entries()) {
    await setDoc(doc(db, "users/closing/orders", String(i)), order);
  }
  const expected = { revenue: 1895, txCount: 2, walkInRevenue: 913, deliveryRevenue: 982 };
  expect(computeDailyClosing(orders, day)).toMatchObject(expected);
  expect(await readPastClosing(account, false, day)).toMatchObject({ ...expected, provisional: false });
  await disableNetwork(db);
  try {
    expect(await readPastClosing(account, false, day)).toMatchObject({ ...expected, provisional: true });
  } finally {
    await enableNetwork(db);
  }
});

it("reconciles a 60-sale day with the live register, history and Z-reading", async () => {
  const account = { uid: "busy-day" };
  const db = env.authenticatedContext(account.uid).firestore();
  state.db = db;
  const today = getLocalDateKey(new Date());
  for (let i = 0; i < 60; i++) {
    await createOrderAtomic(account, false, {
      raw_date: today, created_at: new Date(Date.now() + i).toISOString(),
      total: 12.25, order_type: i % 2 ? "delivery" : "pos",
      items: [{ name: "Apples", quantity: 1.25, subtotal: 12.25, unit: "kg" }]
    });
  }
  let stop;
  try {
    const live = await new Promise((resolve, reject) => {
      stop = listenToActiveOrders(account, false, resolve, reject);
    });
    expect(new Set(live.map((row) => row.id)).size).toBe(60);
    const report = computeDailyClosing(live, today);
    expect(report).toMatchObject({ txCount: 60, revenue: 735, itemsSold: 75, deliveryCount: 30 });
    expect(await fetchOrdersByDate(account, false, today)).toHaveLength(60);
    const stats = await getDoc(doc(db, "users/busy-day/daily_stats", today));
    expect(stats.data()).toMatchObject({ orders_count: 60, revenue: 735, items_sold: 75 });
  } finally {
    stop?.();
  }
});

it("keeps requested weights and counts through pre-order editing, fulfillment and reopening", async () => {
  state.db = owner;
  const request = { customer_name: "Test", target_date: day, items: [
    { name: "Apples", unit: "kg", quantity: 1.25, price: 99 },
    { name: "Melons", unit: "pc", quantity: 2 }
  ] };
  const id = await savePreOrderRecord(user, true, request);
  const ref = doc(owner, "app_settings/pre_orders/items", id);
  const read = async () => ({ id, ...(await getDoc(ref)).data() });
  expect((await read()).items[0]).not.toHaveProperty("price");
  request.items[0].quantity = 1.75;
  await savePreOrderRecord(user, true, request, id);
  const summary = () => read().then((order) => buildBuyingSummary([order]).map((row) => row.totalRequestedQty));
  expect(await summary()).toEqual([1.75, 2]);
  await markPreOrderFulfilled(user, true, id, "sale");
  expect(await summary()).toEqual([]);
  await reopenPreOrderRecord(user, true, id);
  expect(await summary()).toEqual([1.75, 2]);
});
