import { describe, it, expect } from "vitest";
import {
  roundCentavos,
  roundWeight,
  computeItemSubtotal,
  computeCartTotal,
  isWeightUnit,
  isDeliveryOrder
} from "./moneyUtils";

describe("roundCentavos", () => {
  it("rounds half-centavo values up, including float-unfriendly ones", () => {
    expect(roundCentavos(1.005)).toBe(1.01);
    expect(roundCentavos(2.675)).toBe(2.68);
    expect(roundCentavos(1234.565)).toBe(1234.57);
    expect(roundCentavos(2.055)).toBe(2.06);
  });

  it("removes floating-point drift", () => {
    expect(roundCentavos(0.1 + 0.2)).toBe(0.3);
    expect(roundCentavos(1.1 * 3)).toBe(3.3);
  });

  it("rounds negatives symmetrically (refunds / undo deltas)", () => {
    expect(roundCentavos(-1.005)).toBe(-1.01);
    expect(roundCentavos(-0.004)).toBe(0);
    expect(Object.is(roundCentavos(-0.004), 0)).toBe(true);
  });

  it("handles numeric strings and invalid input", () => {
    expect(roundCentavos("12.345")).toBe(12.35);
    expect(roundCentavos(NaN)).toBe(0);
    expect(roundCentavos(undefined)).toBe(0);
    expect(roundCentavos(Infinity)).toBe(0);
  });
});

describe("roundWeight", () => {
  it("rounds to the nearest gram, ties up", () => {
    expect(roundWeight(0.65)).toBe(0.65);
    expect(roundWeight(0.0005)).toBe(0.001);
    expect(roundWeight(1.2344)).toBe(1.234);
    expect(roundWeight(1.2345)).toBe(1.235);
  });

  it("returns 0 for zero, negative or invalid quantities", () => {
    expect(roundWeight(0)).toBe(0);
    expect(roundWeight(-1)).toBe(0);
    expect(roundWeight("abc")).toBe(0);
  });
});

describe("computeItemSubtotal", () => {
  it("matches the landing-page examples exactly", () => {
    expect(computeItemSubtotal(140, 0.65)).toBe(91);
    expect(computeItemSubtotal(20, 3)).toBe(60);
    expect(computeItemSubtotal(165, 1.4)).toBe(231);
    expect(computeItemSubtotal(220, 0.75)).toBe(165);
  });

  it("rounds exact half-centavo results up consistently", () => {
    expect(computeItemSubtotal(5, 0.411)).toBe(2.06); // 2.055
    expect(computeItemSubtotal(5, 0.412)).toBe(2.06); // 2.06
    expect(computeItemSubtotal(25, 0.001)).toBe(0.03); // 0.025
  });

  it("agrees with exact integer arithmetic across a price/weight grid (incl. ties)", () => {
    const mismatches = [];
    let checked = 0;
    let ties = 0;
    for (let priceCents = 500; priceCents <= 30000; priceCents += 55) {
      for (let grams = 1; grams <= 1200; grams += 1) {
        const expected = Math.floor((priceCents * grams + 500) / 1000) / 100;
        const got = computeItemSubtotal(priceCents / 100, grams / 1000);
        if (got !== expected) mismatches.push([priceCents / 100, grams / 1000, got, expected]);
        if ((priceCents * grams) % 1000 === 500) ties++;
        checked++;
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([]);
    expect(checked).toBeGreaterThan(300000);
    expect(ties).toBeGreaterThan(1000);
  }, 30000);

  it("returns 0 for missing price or quantity", () => {
    expect(computeItemSubtotal(0, 2)).toBe(0);
    expect(computeItemSubtotal(150, 0)).toBe(0);
    expect(computeItemSubtotal(undefined, undefined)).toBe(0);
    expect(computeItemSubtotal("150", "0.5")).toBe(75);
  });
});

describe("computeCartTotal", () => {
  it("sums subtotals without drift", () => {
    expect(computeCartTotal([{ subtotal: 0.1 }, { subtotal: 0.2 }])).toBe(0.3);
    expect(computeCartTotal(Array.from({ length: 10 }, () => ({ subtotal: 0.1 })))).toBe(1);
  });

  it("matches the landing-page ticket", () => {
    const cart = [
      { price: 140, quantity: 0.65 },
      { price: 20, quantity: 3 },
      { price: 165, quantity: 1.4 }
    ];
    expect(computeCartTotal(cart)).toBe(382);
  });

  it("prefers a stored subtotal and falls back to price x quantity", () => {
    expect(computeCartTotal([{ subtotal: 50, price: 999, quantity: 9 }])).toBe(50);
    expect(computeCartTotal([{ price: 35, quantity: 2 }])).toBe(70);
  });

  it("handles empty and invalid input", () => {
    expect(computeCartTotal([])).toBe(0);
    expect(computeCartTotal()).toBe(0);
    expect(computeCartTotal(null)).toBe(0);
  });
});

describe("isWeightUnit", () => {
  it("separates weighed units from counted units", () => {
    expect(isWeightUnit("kg")).toBe(true);
    expect(isWeightUnit(" KG ")).toBe(true);
    expect(isWeightUnit("kilo")).toBe(true);
    expect(isWeightUnit("g")).toBe(true);
    ["pc", "tali", "pack", "", undefined].forEach((u) => expect(isWeightUnit(u)).toBe(false));
  });
});

describe("isDeliveryOrder", () => {
  it("trusts order_type when it says delivery", () => {
    expect(isDeliveryOrder({ order_type: "delivery" })).toBe(true);
  });

  it("detects legacy v1 orders by address", () => {
    expect(isDeliveryOrder({ order_type: "pos", address: "Blk 4 Lot 12" })).toBe(true);
    expect(isDeliveryOrder({ order_type: "pos", address: "Walk-in" })).toBe(false);
    expect(isDeliveryOrder({ address: "  in-store " })).toBe(false);
    expect(isDeliveryOrder({})).toBe(false);
    expect(isDeliveryOrder(null)).toBe(false);
  });
});
