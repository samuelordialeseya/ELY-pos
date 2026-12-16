import React, { useMemo, memo } from "react";
import {
  Package,
  MagnifyingGlass,
  Plus,
  Check,
  OrangeSlice,
  Leaf,
  Carrot,
  Basket
} from "@phosphor-icons/react";
import { getCategoryTheme } from "../../utils/themeUtils";
import { roundWeight } from "../../utils/moneyUtils";

const CATEGORY_PILL = {
  "cat-chip-fruits": { Icon: OrangeSlice, tone: "fruits", label: "Fruits" },
  "cat-chip-vegetables": { Icon: Leaf, tone: "vegetables", label: "Vegetables" },
  "cat-chip-roots": { Icon: Carrot, tone: "roots", label: "Roots" },
  "cat-chip-general": { Icon: Basket, tone: "general", label: null }
};

/**
 * Memoized single product card.
 * Prevents iPad Air 2 from re-rendering all 100+ cards when only 1 item's cart quantity changes
 * or when the cashier types customer details in the CartSidebar.
 *
 * Top row: category pill, and an In-cart pill once the item is in the cart (the category
 * pill then shrinks to its icon so both always fit). Then a large name and price for an
 * older cashier. The whole card is the tap target.
 */
const ProductCard = memo(function ProductCard({
  fruit,
  cartQty,
  onSelectProduct
}) {
  const pill = useMemo(() => {
    const theme = getCategoryTheme(fruit.category, fruit.name);
    const base = CATEGORY_PILL[theme.chipClass] || CATEGORY_PILL["cat-chip-general"];
    return { ...base, label: base.label || theme.label };
  }, [fruit.category, fruit.name]);
  const { Icon } = pill;

  const [pesos, centavos] = Number(fruit.price || 0).toFixed(2).split(".");
  const inCart = cartQty > 0;

  return (
    <button
      type="button"
      className={`food-card${inCart ? " is-in-cart" : ""}`}
      aria-haspopup="dialog"
      aria-label={`Add ${fruit.name}, ₱${pesos}.${centavos} per ${fruit.unit}${inCart ? ", " + cartQty + " " + fruit.unit + " in cart" : ""}`}
      onClick={() => onSelectProduct(fruit)}
    >
      <span className="food-card-top" aria-hidden="true">
        <span className={`card-cat-pill tone-${pill.tone}`}>
          <Icon size={14} weight="fill" />
          <span className="card-cat-label">{pill.label}</span>
        </span>
        {inCart && (
          <span className="card-cart-pill">
            <Check size={13} weight="bold" />
            {cartQty} {fruit.unit}
          </span>
        )}
      </span>
      <span className="food-name">{fruit.name}</span>
      <span className="food-card-foot">
        <span className="food-price">
          <span className="price-amount">
            <span className="price-currency">₱</span>
            {Number(pesos).toLocaleString("en-PH")}
            <span className="price-cents">.{centavos}</span>
          </span>
          <span className="price-unit">per {fruit.unit}</span>
        </span>
        <span className="card-add-icon" aria-hidden="true">
          <Plus size={18} weight="bold" />
        </span>
      </span>
    </button>
  );
});

function ProductCatalog({
  fruits = [],
  cart = [],
  posSelectedCategory = "All",
  posSearchTerm = "",
  onSelectProduct,
  onNavigateToInventory,
  onClearFilters
}) {
  // Precompute O(1) lookup map for in-cart quantities instead of O(Products * Cart) per render
  const cartQtyMap = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    for (let i = 0; i < cart.length; i++) {
      const item = cart[i];
      const qty = Number(item.quantity) || 0;
      if (item.productId) {
        byId.set(item.productId, roundWeight((byId.get(item.productId) || 0) + qty));
      }
      if (item.name) {
        byName.set(item.name, roundWeight((byName.get(item.name) || 0) + qty));
      }
    }
    return { byId, byName };
  }, [cart]);

  const normalizedSearch = posSearchTerm.trim().toLowerCase();

  const filteredFruits = useMemo(() => {
    return fruits.filter((f) => {
      const matchCategory =
        posSelectedCategory === "All" || f.category === posSelectedCategory;
      const matchSearch =
        !normalizedSearch ||
        (f.name || "").toLowerCase().includes(normalizedSearch);
      return matchCategory && matchSearch;
    });
  }, [fruits, posSelectedCategory, normalizedSearch]);

  if (fruits.length === 0) {
    return (
      <div className="product-grid">
        <div className="empty-catalog-state">
          <Package size={44} className="empty-catalog-icon" />
          <h3>Your Product Catalog is Empty</h3>
          <p>
            No products added yet. Visit Inventory to add your first item and
            start ringing up sales.
          </p>
          <button
            type="button"
            className="btn-empty-add"
            onClick={onNavigateToInventory}
          >
            Go to Inventory
          </button>
        </div>
      </div>
    );
  }

  if (filteredFruits.length === 0) {
    return (
      <div className="product-grid">
        <div className="pos-empty-filter-state">
          <MagnifyingGlass size={38} className="empty-search-icon" />
          <h3>No products found</h3>
          <p>
            No items match "{posSearchTerm}" in {posSelectedCategory}.
          </p>
          <button
            type="button"
            className="btn-clear-pos-filters"
            onClick={onClearFilters}
          >
            Clear Search & Filters
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="product-grid">
      {filteredFruits.map((f) => {
        const cartQty =
          (f.id && cartQtyMap.byId.get(f.id)) ||
          cartQtyMap.byName.get(f.name) ||
          0;

        return (
          <ProductCard
            key={f.id}
            fruit={f}
            cartQty={cartQty}
            onSelectProduct={onSelectProduct}
          />
        );
      })}
    </div>
  );
}

export default memo(ProductCatalog);
