import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { beforeAll, afterAll, it, expect, vi } from "vitest";

const state = vi.hoisted(() => ({ db: null }));
vi.mock("../src/firebaseClient.js", () => ({ get db() { return state.db; } }));
import { createOrderAtomic, undoOrderAtomic, fetchOrdersByDate, fetchOrdersByDateRange } from "../src/services/orderService.js";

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
