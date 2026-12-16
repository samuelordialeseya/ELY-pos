import { describe, expect, it } from "vitest";
import { getCategoryStyle } from "./themeUtils";

describe("getCategoryStyle", () => {
  it("shows the owner's own category name, not a guess from the product", () => {
    expect(getCategoryStyle("Vegetables").label).toBe("Vegetables");
    expect(getCategoryStyle("  Frozen Goods ").label).toBe("Frozen Goods");
  });

  it("falls back to Produce, the name Inventory saves for a blank category", () => {
    expect(getCategoryStyle("").label).toBe("Produce");
    expect(getCategoryStyle(undefined).label).toBe("Produce");
  });

  it("gives familiar categories a matching colour and icon in any case", () => {
    expect(getCategoryStyle("FRUITS")).toMatchObject({ tone: "orange", icon: "fruit" });
    expect(getCategoryStyle("Leafy Greens")).toMatchObject({ tone: "green", icon: "leaf" });
    expect(getCategoryStyle("Roots & Spices")).toMatchObject({ tone: "amber", icon: "root" });
  });

  it("keeps a custom category the same colour everywhere", () => {
    const first = getCategoryStyle("Kakanin Specials");
    expect(getCategoryStyle("kakanin specials ").tone).toBe(first.tone);
    expect(getCategoryStyle("Imported Goods")).toMatchObject({ icon: "tag" });
  });
});
