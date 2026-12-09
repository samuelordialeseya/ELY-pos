/**
 * Precision Financial & Scale Math Engine for ELY.pos v2.0
 * Eliminates IEEE-754 floating-point drift on centavos and scale weights.
 */

/**
 * Rounds to `places` decimals, half away from zero, using the number's decimal
 * representation (so 1.005 -> 1.01) instead of binary floating-point arithmetic.
 */
function roundDecimal(num, places) {
  if (!Number.isFinite(num)) return 0;
  const sign = num < 0 ? -1 : 1;
  const abs = Math.abs(num);
  const shifted = Number(`${abs}e${places}`);
  // Very large/small values stringify in exponent form; fall back to plain math.
  const rounded = Number.isFinite(shifted)
    ? Math.round(shifted)
    : Math.round(abs * 10 ** places);
  const result = Number(`${rounded}e-${places}`);
  return result === 0 ? 0 : sign * result;
}

/**
 * Rounds any numeric value to exact 2-decimal Philippine Centavos (₱0.01).
 */
export function roundCentavos(amount) {
  return roundDecimal(Number(amount), 2);
}

/**
 * Rounds scale weight/quantity to 3 decimal places (nearest gram: 0.001 kg).
 */
export function roundWeight(qty) {
  const num = Number(qty);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return roundDecimal(num, 3);
}

/**
 * Computes exact item subtotal from unit price and quantity.
 * Uses integer math (centavos x grams) so half-centavo ties always round up
 * instead of depending on floating-point noise.
 */
export function computeItemSubtotal(price, quantity) {
  const p = Number(price) || 0;
  const priceCents = Math.round(roundCentavos(p) * 100);
  const grams = Math.round(roundWeight(quantity) * 1000);
  if (priceCents === 0 || grams === 0) return 0;
  const sign = priceCents < 0 ? -1 : 1;
  const cents = Math.floor((Math.abs(priceCents) * grams + 500) / 1000);
  return (sign * cents) / 100;
}

/**
 * Computes exact total across an array of cart/order items in integer centavos
 * to prevent cumulative floating-point drift.
 */
export function computeCartTotal(items = []) {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const totalCentavos = items.reduce((sumCents, item) => {
    const itemSub = item.subtotal !== undefined
      ? roundCentavos(item.subtotal)
      : computeItemSubtotal(item.price, item.quantity);
    return sumCents + Math.round(itemSub * 100);
  }, 0);
  return totalCentavos / 100;
}

/**
 * Determines if a product unit is measured by weight (kg/kilo) vs discrete count (pc, tali, pack).
 */
export function isWeightUnit(unit = "") {
  const normalized = String(unit || "").trim().toLowerCase();
  return normalized.includes("kg") || normalized.includes("kilo") || normalized === "g";
}

/**
 * Backward-compatible helper to classify whether an order is a Delivery or Walk-in POS sale.
 * Handles historical v1 orders where order_type was hardcoded to 'pos' despite having a delivery address.
 */
export function isDeliveryOrder(order) {
  if (!order) return false;
  if (order.order_type === "delivery") return true;
  const addr = String(order.address || "").trim().toLowerCase();
  return Boolean(addr && addr !== "walk-in" && addr !== "walk in" && addr !== "in-store");
}
