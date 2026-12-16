import useDialogFocus from "../../hooks/useDialogFocus";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { PencilSimple, X, Storefront, Truck } from "@phosphor-icons/react";
import { isDeliveryOrder } from "../../utils/moneyUtils";

import useExitPresence from "../../hooks/useExitPresence";

export default function EditOrderModal({
  order: incomingOrder,
  onSave,
  onClose
}) {
  const [order, motion] = useExitPresence(incomingOrder);
  const dialogRef = useDialogFocus(Boolean(incomingOrder), "[data-initial-focus]");
  const [customerName, setCustomerName] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!order) return;
    setCustomerName(order.customer_name || "");
    const rawAddr = String(order.address || "").trim();
    const isWalkInDefault =
      !rawAddr ||
      rawAddr.toLowerCase() === "walk-in" ||
      rawAddr.toLowerCase() === "walk in" ||
      rawAddr.toLowerCase() === "in-store";
    setAddress(isWalkInDefault ? "" : rawAddr);
    setDeliveryNotes(order.delivery_notes || "");
    setIsSaving(false);
  }, [order]);

  useEffect(() => {
    if (!incomingOrder) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSaving) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [incomingOrder, isSaving, onClose]);

  if (!order) return null;

  const rawShortId = order.id
    ? String(order.id).replace(/^demo-order-|^demo-ord-/, "").slice(-6).toUpperCase()
    : "0000";
  const orNumber =
    order.or_number ||
    (rawShortId.startsWith("OR-") || rawShortId.startsWith("RCP-")
      ? rawShortId
      : `OR-${rawShortId}`);

  const trimmedName = customerName.trim();
  const normalizedAddress = address.trim() || "Walk-in";
  const isDelivery = isDeliveryOrder({ address: normalizedAddress });
  const canSubmit = trimmedName.length > 0 && !isSaving;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setIsSaving(true);
    try {
      await onSave?.(
        order.id,
        {
          customer_name: trimmedName,
          address: normalizedAddress,
          delivery_notes: isDelivery ? deliveryNotes.trim() : ""
        },
        order.raw_date
      );
      onClose?.();
    } finally {
      setIsSaving(false);
    }
  };

  return createPortal(
    <div
      className="confirm-modal-overlay"
      data-motion={motion}
      inert={motion === "closing"}
      onClick={() => !isSaving && onClose?.()}
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-order-modal-title"
    >
      <div
        className="confirm-modal-card edit-order-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-modal-header">
          <div className="edit-order-title-group">
            <div className="confirm-modal-icon confirm-icon-primary">
              <PencilSimple size={20} weight="bold" />
            </div>
            <div>
              <h4 id="edit-order-modal-title" className="confirm-modal-title">
                Edit Order Details
              </h4>
              <div className="edit-order-meta-row">
                <span className="order-or-number">{orNumber}</span>
                <span
                  className={`history-pay-type ${
                    isDelivery ? "pay-gcash" : "pay-cash"
                  }`}
                >
                  {isDelivery ? (
                    <span className="edit-order-type-inner">
                      <Truck size={11} weight="bold" /> Delivery
                    </span>
                  ) : (
                    <span className="edit-order-type-inner">
                      <Storefront size={11} weight="bold" /> Walk-In
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="confirm-modal-close"
            onClick={() => !isSaving && onClose?.()}
            disabled={isSaving}
            aria-label="Close edit order dialog"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="edit-order-form">
          <div className="edit-order-field">
            <label htmlFor="edit-order-customer-name" className="edit-order-label">
              Customer Name <span className="required-star">*</span>
            </label>
            <input
              id="edit-order-customer-name"
              type="text"
              className="edit-order-input"
              placeholder="e.g. Maria Clara or Walk-in Customer"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              data-initial-focus=""
              disabled={isSaving}
              required
            />
          </div>

          <div className="edit-order-field">
            <div className="edit-order-label-row">
              <label htmlFor="edit-order-address" className="edit-order-label">
                Address
              </label>
              {isDelivery && (
                <button
                  type="button"
                  className="edit-order-walkin-btn"
                  onClick={() => setAddress("")}
                  disabled={isSaving}
                  title="Clear address to mark as Walk-in"
                >
                  Set Walk-in
                </button>
              )}
            </div>
            <input
              id="edit-order-address"
              type="text"
              className="edit-order-input"
              placeholder="e.g. Phase 4, or leave blank for Walk-in"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              disabled={isSaving}
            />
          </div>

          {isDelivery && (
            <div className="edit-order-field">
              <label htmlFor="edit-order-notes" className="edit-order-label">
                Delivery Notes
              </label>
              <input
                id="edit-order-notes"
                type="text"
                className="edit-order-input"
                placeholder="Delivery notes / landmarks (optional)"
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                disabled={isSaving}
              />
            </div>
          )}

          <div className="confirm-modal-actions">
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
              className="btn-confirm-action btn-confirm-primary"
              disabled={!canSubmit}
            >
              {isSaving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
