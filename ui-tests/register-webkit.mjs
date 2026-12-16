// See docs/v2-release-plan.md. Only the local demo can be reached by this browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { webkit } = require(process.env.DELIVERY_PLAYWRIGHT_PATH || "playwright");
const origin = "http://127.0.0.1:5279";
const browser = await webkit.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true,
    serviceWorkers: "block", reducedMotion: "reduce"
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const local = url.origin === origin && !/^\/(google\.firestore|identitytoolkit|securetoken|v1\/projects|api\/)/.test(url.pathname);
    return local ? route.continue() : route.abort();
  });
  await page.addInitScript(() => localStorage.setItem("elypos_is_demo", "true"));
  const tap = selector => page.locator(selector).first().tap();
  const text = label => page.getByText(label, { exact: true }).last().tap();
  const navigate = name => tap('[aria-label^="' + name + '"]');
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  async function center(selector) {
    const point = await page.locator(selector).last().evaluate(el => {
      const rect = el.getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    });
    assert.ok(point, selector + " obscured at " + JSON.stringify(page.viewportSize()));
    return point;
  }

  await page.goto(origin + "/#app");
  await navigate("Point of Sale");
  await tap(".delivery-alert-trigger");
  for (const width of [920, 901, 960, 1024, 1180, 1281, 820, 390, 320]) {
    await resize(width, 768);
    const bounds = await page.locator(".header-top-row").evaluate(row => {
      const box = selector => row.querySelector(selector).getBoundingClientRect();
      const panel = box(".delivery-alert-panel");
      const header = row.getBoundingClientRect();
      const title = box(".header-left");
      const controls = box(".header-right-info");
      return {
        fits: panel.left >= header.left - 1 && panel.right <= header.right + 1,
        spaced: controls.left - title.right >= 8 || controls.top - title.bottom >= 8
      };
    });
    assert.ok(bounds.fits && bounds.spaced, "Alert layout at " + width + ": " + JSON.stringify(bounds));
    await center(".delivery-alert-dismiss");
  }
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".delivery-alert-trigger").getAttribute("aria-expanded"), "false");
  await resize(1024, 768);
  console.log("Delivery alerts and header spacing passed");
  for (const width of [390, 320]) {
    await resize(width, 844);
    const nav = await page.evaluate(() => {
      const bar = document.querySelector(".sidebar").getBoundingClientRect();
      const boxes = [...document.querySelectorAll(".nav-item, .sidebar-settings-btn")].map(el => el.getBoundingClientRect());
      const onScreen = boxes.every(b => b.left >= 0 && b.right <= innerWidth + 0.5 && b.top >= bar.top && b.bottom <= bar.bottom + 0.5);
      const overlap = boxes.some((b, i) => boxes.slice(i + 1).some(c => b.left < c.right - 0.5 && c.left < b.right - 0.5));
      return { count: boxes.length, onScreen, overlap };
    });
    assert.ok(nav.count === 7 && nav.onScreen && !nav.overlap, "Phone tabs at " + width + ": " + JSON.stringify(nav));
  }
  await resize(1024, 768);
  console.log("Phone tab bar fits every section");
  async function checkTargets(selector) {
    const sizes = await page.locator(selector).evaluateAll(nodes =>
      nodes.filter(el => el.offsetWidth).map(el => [el.className, el.offsetWidth, el.offsetHeight])
    );
    assert.ok(sizes.length, selector);
    for (const [name, w, h] of sizes) assert.ok(w >= 44 && h >= 44, name + " " + w + "x" + h);
  }
  const focused = selector => page.locator(selector + ":focus").waitFor({ timeout: 3000 });
  await page.locator(".food-card").first().focus();
  await page.keyboard.press("Enter");
  await focused(".weighin-modal-content");
  await checkTargets(".weighin-modal-content button");
  await page.keyboard.press("1");
  await page.locator(".weighin-preset-chip").first().focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".weighin-preset-chip").first().getAttribute("aria-pressed"), "true");
  await page.locator(".weighin-confirm-btn").focus();
  await page.keyboard.press("Tab");
  await focused(".weighin-close-btn");
  await page.keyboard.press("Shift+Tab");
  await focused(".weighin-confirm-btn");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await focused(".food-card");
  await page.locator(".cart-empty-state").waitFor();
  await tap(".food-card");
  await tap(".weighin-preset-chip");
  await tap(".weighin-confirm-btn");
  await checkTargets(".btn-remove-item, .bill-item-qty-badge, .cart-customer-toggle");
  await page.locator(".btn-remove-item").first().focus();
  await page.keyboard.press("Enter");
  await focused(".btn-confirm-cancel");
  await page.keyboard.press("Escape");
  await focused(".btn-remove-item");
  console.log("Keyboard navigation, dialog focus and cart touch targets passed");
  for (const [w, h] of [[768, 1024], [820, 1180], [834, 1194], [390, 844]]) {
    await resize(w, h);
    await center(".mobile-cart-toggle-pill");
    await center(".btn-checkout");
    await tap(".mobile-cart-toggle-pill");
    await tap(".btn-close-mobile-cart");
  }
  await resize(1024, 768);
  await tap(".btn-checkout");
  await page.locator(".receipt-footer-btn-group").waitFor();
  // Check after the former success toast would have faded, inside the 15s undo window.
  await page.waitForTimeout(3100);
  for (const [w, h] of [[1180, 820], [1194, 834], [1366, 1024], [820, 1180], [390, 844], [1024, 768]]) {
    await resize(w, h);
    await checkTargets(".receipt-modal-card button, .receipt-send-input");
    await center(".receipt-footer-btn-group button");
  }
  const done = await center(".receipt-footer-btn-group button");
  await page.touchscreen.tap(done.x, done.y);
  await page.locator(".cart-empty-state").waitFor();
  await tap(".btn-undo-checkout");
  await page.locator(".bill-sidebar").getByText("Avocado Davao").waitFor();
  console.log("Cart, receipt and explicit undo passed");

  await navigate("Transaction");
  await text("Recent Orders");
  for (const width of [956, 820, 768, 390, 320]) {
    await resize(width, 1024);
    const layout = await page.locator(".orders-controls-bar:visible").evaluate(bar => {
      const input = bar.querySelector(".orders-search-input");
      const css = getComputedStyle(input);
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
      const available = input.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const y = selector => bar.querySelector(selector).getBoundingClientRect().top;
      return {
        fits: bar.scrollWidth <= bar.clientWidth && ctx.measureText(input.placeholder).width <= available,
        aligned: Math.abs(y(".orders-payment-chips") - y(".orders-export-actions")) < 2
      };
    });
    assert.ok(layout.fits, "History controls clipped at " + width);
    if (width >= 820) assert.ok(layout.aligned, "History actions wrapped at " + width);
  }
  await resize(1024, 768);
  await text("Reset Filters");
  console.log("Recent Orders toolbar passed");
  await text("For Delivery");
  assert.match(await page.locator(".kpi-sales").innerText(), /982\.00/);
  await page.locator(".orders-search-box input:visible").fill("Maria");
  await text("Z-Reading");
  assert.match(await page.locator("#z-reading-sheet").innerText(), /1,895\.00/);
  await page.keyboard.press("Escape");
  await navigate("Dashboard");
  await page.locator("#dashboard-timeframe").selectOption("week");
  await text("Sales Summary");
  assert.doesNotMatch(await page.locator("#z-reading-sheet").innerText(), /Z-READING|Shift Window/);
  await page.keyboard.press("Escape");
  console.log("Full-day and period reports passed");

  // Every screen fits its width, and the iPad catalog keeps the real table.
  const screens = ["Dashboard", "Point of Sale", "Pre-Orders", "Product Catalog", "Transaction and Order History", "Delivery Manifests", "Store Settings"];
  for (const [w, h] of [[1024, 768], [820, 1180], [390, 844], [320, 568]]) {
    await resize(w, h);
    for (const name of screens) {
      await navigate(name);
      await page.waitForTimeout(150);
      const fit = await page.evaluate(() => {
        const spill = [...document.querySelectorAll(".main-viewport :is(input,select,button)")].filter(el => el.getClientRects().length).find(el => {
          const card = el.parentElement.closest("[class*=card], section");
          if (!card) return false;
          const a = el.getBoundingClientRect(), b = card.getBoundingClientRect();
          return a.right > b.right + 1 || a.left < b.left - 1;
        });
        return { overflow: document.documentElement.scrollWidth - innerWidth, spill: spill?.className || null };
      });
      assert.ok(fit.overflow <= 0 && !fit.spill, `${name} at ${w}px: ${JSON.stringify(fit)}`);
    }
    if (w >= 701) {
      await navigate("Product Catalog");
      const rowHeight = await page.locator(".inv-table tbody tr").first().evaluate(r => r.getBoundingClientRect().height);
      assert.ok(rowHeight < 100, `Catalog rows at ${w}px are ${rowHeight}px tall`);
    }
  }
  await resize(320, 568);
  await navigate("Pre-Orders");
  await tap(".btn-new-preorder");
  const form = await page.evaluate(() => {
    const name = document.querySelector('.preorder-modal-card input[placeholder^="e.g. Aling"]');
    name.scrollIntoView({ block: "center" });
    const b = name.getBoundingClientRect();
    return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === name;
  });
  assert.ok(form, "Pre-order customer name is reachable on a 320px phone");
  await page.keyboard.press("Escape");
  await resize(1024, 768);
  console.log("Every screen fits from 1024px to 320px");

  await navigate("Delivery Manifests");
  await text("Select All Pending");
  assert.match(await page.locator(".manifest-total-line").innerText(), /649\.00/);
  await tap(".completed-stops summary");
  await tap(".completed-stop button");
  await text("Select All Pending");
  await tap(".btn-start-rider-link");
  const url = new URL(await page.locator(".delivery-session-panel input").inputValue());
  assert.equal(url.origin, origin);
  assert.match(url.hash, /^#delivery\/demo-/);
  await page.goto(url.href);
  await resize(390, 844);
  await tap(".rider-delivered-btn");
  const amounts = await page.locator(".rider-total-collectible").innerText();
  assert.match(amounts, /Remaining: .(333|649)\.00/);
  assert.match(amounts, /Trip total: .982\.00/);
  console.log("Pending selection, reopening and rider totals passed");
} finally {
  await browser.close();
}
