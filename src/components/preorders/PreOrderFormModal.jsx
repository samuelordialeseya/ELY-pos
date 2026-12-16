import useDialogFocus from "../../hooks/useDialogFocus";
import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  MagnifyingGlass,
  CalendarBlank,
  Package,
  Trash,
  PencilSimple,
  Check
} from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import useExitPresence from "../../hooks/useExitPresence";
import WeightKeypadModal from "../pos/WeightKeypadModal";
import { getLocalDateKey } from "../../data/demoSeed";
import { roundWeight, isWeightUnit } from "../../utils/moneyUtils";

const generateTempId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `po-it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

function getTomorrowKey() {
  return getLocalDateKey(new Date(Date.now() + 86400000));
}

export default function PreOrderFormModal({
  isOpen,
  initialPreOrder = null,
  fruits = [],
  onSave,
  onClose
}) {
  const [customerName, setCustomerName] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [targetDate, setTargetDate] = useState(getTomorrowKey);
  const [items, setItems] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [isSaving, setIsSaving] = useState(false);

  // Weight-only keypad state
  const [activeProduct, setActiveProduct] = useState(null);
  const [editingItemId, setEditingItemId] = useState(null);
  const [qtyStr, setQtyStr] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    if (initialPreOrder) {
      setCustomerName(initialPreOrder.customer_name || "");
      const rawAddr = String(initialPreOrder.address || "").trim();
      const isWalkInDefault =
        !rawAddr ||
        rawAddr.toLowerCase() === "walk-in" ||
        rawAddr.toLowerCase() === "walk in" ||
        rawAddr.toLowerCase() === "in-store";
      setAddress(isWalkInDefault ? "" : rawAddr);
      setDeliveryNotes(initialPreOrder.delivery_notes || "");
      setTargetDate(initialPreOrder.target_date || getTomorrowKey());
      setItems(
        (Array.isArray(initialPreOrder.items) ? initialPreOrder.items : []).map((it, i) => ({
          cartId: it.cartId || `po-edit-${i}-${Date.now()}`,
          productId: it.productId || null,
          name: it.name,
          unit: it.unit || "kg",
          category: it.category || "Produce",
          special_flag: it.special_flag || "",
          requested_qty: roundWeight(
            it.requested_qty !== undefined ? it.requested_qty : it.quantity
          )
        }))
      );
    } else {
      setCustomerName("");
      setAddress("");
      setDeliveryNotes("");
      setTargetDate(getTomorrowKey());
      setItems([]);
    }
    setSearchTerm("");
    setSelectedCategory("All");
    setActiveProduct(null);
    setEditingItemId(null);
    setQtyStr("");
    setIsSaving(false);
  }, [isOpen, initialPreOrder]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !activeProduct && !isSaving) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, activeProduct, isSaving, onClose]);

  const categories = useMemo(
    () => ["All", ...new Set(fruits.map((f) => f.category).filter(Boolean))],
    [fruits]
  );

  const filteredFruits = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return fruits.filter((f) => {
      const catOk = selectedCategory === "All" || f.category === selectedCategory;
      const searchOk = !q || (f.name || "").toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [fruits, selectedCategory, searchTerm]);

  const itemQtyByProduct = useMemo(() => {
    const map = new Map();
    items.forEach((it) => {
      const key = it.productId || it.name;
      map.set(key, it.requested_qty);
    });
    return map;
  }, [items]);

  const [visible, motion] = useExitPresence(isOpen ? true : null);
  const dialogRef = useDialogFocus(isOpen, "[data-initial-focus]");
  if (!visible) return null;

  const isDelivery = Boolean(
    address.trim() &&
      address.trim().toLowerCase() !== "walk-in" &&
      address.trim().toLowerCase() !== "walk in"
  );

  const handleOpenProductPicker = (fruit) => {
    const existing = items.find(
      (it) => (fruit.id && it.productId === fruit.id) || it.name === fruit.name
    );
    if (existing) {
      setEditingItemId(existing.cartId);
      setActiveProduct(fruit);
      setQtyStr(existing.requested_qty > 0 ? String(existing.requested_qty) : "");
    } else {
      setEditingItemId(null);
      setActiveProduct(fruit);
      setQtyStr("");
    }
  };

  const handleEditDraftItem = (item) => {
    setEditingItemId(item.cartId);
    setActiveProduct({
      id: item.productId || item.cartId,
      name: item.name,
      unit: item.unit,
      category: item.category || "Produce",
      special_flag: item.special_flag || "",
      price: 0
    });
    setQtyStr(item.requested_qty > 0 ? String(item.requested_qty) : "");
  };

  const commitItemQty = (rawQty) => {
    if (!activeProduct) return;
    const rounded = roundWeight(rawQty);

    setItems((prev) => {
      if (editingItemId) {
        return prev.map((it) =>
          it.cartId === editingItemId ? { ...it, requested_qty: rounded } : it
        );
      }
      const existingIdx = prev.findIndex(
        (it) =>
          (activeProduct.id && it.productId === activeProduct.id) ||
          it.name === activeProduct.name
      );
      if (existingIdx !== -1) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          requested_qty: rounded
        };
        return next;
      }
      return [
        ...prev,
        {
          cartId: generateTempId(),
          productId: activeProduct.id || null,
          name: activeProduct.name,
          unit: activeProduct.unit || "kg",
          category: activeProduct.category || "Produce",
          special_flag: activeProduct.special_flag || "",
          requested_qty: rounded
        }
      ];
    });

    setActiveProduct(null);
    setEditingItemId(null);
    setQtyStr("");
  };

  const handleConfirmWeight = () => {
    const parsed = parseFloat(qtyStr);
    if (!parsed || parsed <= 0) return;
    commitItemQty(parsed);
  };

  const handleAddToWeighLater = () => {
    commitItemQty(0);
  };

  const handleRemoveDraftItem = (cartId) => {
    setItems((prev) => prev.filter((it) => it.cartId !== cartId));
  };

  const canSave = customerName.trim().length > 0 && items.length > 0 && !isSaving;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSave) return;
    setIsSaving(true);
    try {
      const savedId = await onSave?.(
        {
          customer_name: customerName.trim(),
          address: address.trim() || "Walk-in",
          delivery_notes: isDelivery ? deliveryNotes.trim() : "",
          target_date: targetDate || getTomorrowKey(),
          items
        },
        initialPreOrder?.id || null
      );
      if (savedId) {
        onClose?.();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return createPortal(
    <>
      <div
        className="preorder-modal-overlay"
        data-motion={motion}
        inert={motion === "closing"}
        onClick={() => !isSaving && onClose?.()}
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="preorder-form-title"
      >
        <div className="preorder-modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="preorder-modal-header">
            <div>
              <h3 id="preorder-form-title">
                {initialPreOrder ? "Edit Pre-Order" : "New Pre-Order"}
              </h3>
              <p className="preorder-modal-sub">
                Enter the customer and requested weights. The POS calculates prices at checkout.
              </p>
            </div>
            <button
              type="button"
              className="confirm-modal-close"
              onClick={() => !isSaving && onClose?.()}
              aria-label="Close pre-order builder"
            >
              <X size={18} weight="bold" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="preorder-modal-body">
            {/* Left / Top: Customer Details + Selected Items */}
            <div className="preorder-form-left">
              <div className="preorder-form-fields">
                <div className="preorder-field-row">
                  <div className="preorder-field">
                    <label htmlFor="po-customer-name">Customer Name *</label>
                    <input
                      id="po-customer-name"
                      type="text"
                      className="customer-input"
                      placeholder="e.g. Aling Nena"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      data-initial-focus=""
                      required
                    />
                  </div>
                  <div className="preorder-field preorder-date-field">
                    <label htmlFor="po-target-date">
                      <CalendarBlank size={13} weight="bold" /> Delivery / Pickup Date
                    </label>
                    <input
                      id="po-target-date"
                      type="date"
                      className="customer-input"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="preorder-field">
                  <label htmlFor="po-address">Address (leave blank for Walk-in / Pickup)</label>
                  <input
                    id="po-address"
                    type="text"
                    className="customer-input"
                    placeholder="e.g. Phase 4, Sampaguita St"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>

                {isDelivery && (
                  <div className="preorder-field">
                    <label htmlFor="po-notes">Delivery Notes (optional)</label>
                    <input
                      id="po-notes"
                      type="text"
                      className="customer-input"
                      placeholder="Landmarks / preferred delivery time"
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="preorder-draft-section">
                <div className="preorder-draft-header">
                  <span>Requested Items ({items.length})</span>
                  <span className="preorder-noprice-note">Weights only</span>
                </div>

                <div className="preorder-draft-list">
                  {items.length === 0 ? (
                    <div className="preorder-draft-empty">
                      <Package size={26} weight="duotone" />
                      <p>Tap produce items on the right to add requested weights.</p>
                    </div>
                  ) : (
                    items.map((item) => (
                      <div key={item.cartId} className="preorder-draft-row">
                        <div className="preorder-draft-info">
                          <strong>{item.name}</strong>
                          <span className="preorder-draft-cat">{item.category || "Produce"}</span>
                        </div>
                        <div className="preorder-draft-actions">
                          <button
                            type="button"
                            className={`preorder-qty-chip ${
                              item.requested_qty > 0 ? "" : "to-weigh"
                            }`}
                            onClick={() => handleEditDraftItem(item)}
                            title="Tap to change requested weight"
                          >
                            <span>
                              {item.requested_qty > 0
                                ? `${item.requested_qty} ${item.unit}`
                                : `To Weigh (${item.unit})`}
                            </span>
                            <PencilSimple size={11} weight="bold" />
                          </button>
                          <button
                            type="button"
                            className="btn-remove-item"
                            onClick={() => handleRemoveDraftItem(item.cartId)}
                            aria-label={`Remove ${item.name}`}
                          >
                            <Trash size={14} weight="bold" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Right: Catalog Picker (Zero Prices) */}
            <div className="preorder-form-right">
              <div className="preorder-picker-controls">
                <div className="pos-search-box">
                  <MagnifyingGlass size={16} className="pos-search-icon" />
                  <input
                    type="text"
                    className="pos-search-input"
                    placeholder="Search produce..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      className="pos-search-clear"
                      onClick={() => setSearchTerm("")}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                <div className="preorder-cat-chips">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`cat-filter-btn ${selectedCategory === cat ? "active" : ""}`}
                      onClick={() => setSelectedCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="preorder-picker-grid">
                {filteredFruits.map((f) => {
                  const key = f.id || f.name;
                  const hasItem = itemQtyByProduct.has(key);
                  const existingQty = itemQtyByProduct.get(key);
                  const isKg = isWeightUnit(f.unit);

                  return (
                    <button
                      key={key}
                      type="button"
                      className={`preorder-prod-card ${hasItem ? "selected" : ""}`}
                      onClick={() => handleOpenProductPicker(f)}
                    >
                      <div className="preorder-prod-top">
                        <span className="preorder-prod-unit">per {f.unit}</span>
                        {hasItem && (
                          <span className="preorder-prod-badge">
                            <Check size={10} weight="bold" />
                            {existingQty > 0
                              ? `${existingQty} ${f.unit}`
                              : isKg
                                ? "To Weigh"
                                : "Added"}
                          </span>
                        )}
                      </div>
                      <span className="preorder-prod-name">{f.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="preorder-modal-footer">
              <button
                type="button"
                className="btn-confirm-cancel"
                onClick={() => !isSaving && onClose?.()}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-preorder-save"
                disabled={!canSave}
                style={{
                  color: canSave ? "#ffffff" : "#94a3b8",
                  WebkitTextFillColor: canSave ? "#ffffff" : "#94a3b8"
                }}
              >
                <ButtonIcon
                  name="checkCircle"
                  size={17}
                  color={canSave ? "#ffffff" : "#94a3b8"}
                />
                <span
                  style={{
                    color: canSave ? "#ffffff" : "#94a3b8",
                    WebkitTextFillColor: canSave ? "#ffffff" : "#94a3b8"
                  }}
                >
                  {isSaving
                    ? "Saving..."
                    : initialPreOrder
                      ? "Save Pre-Order Changes"
                      : "Save Pre-Order"}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <WeightKeypadModal
        product={isOpen ? activeProduct : null}
        qtyStr={qtyStr}
        setQtyStr={setQtyStr}
        isEditingCartItem={Boolean(editingItemId)}
        weightOnlyMode={true}
        onAllowZeroWeight={handleAddToWeighLater}
        onClose={() => {
          setActiveProduct(null);
          setEditingItemId(null);
        }}
        onConfirm={handleConfirmWeight}
      />
    </>,
    document.body
  );
}
