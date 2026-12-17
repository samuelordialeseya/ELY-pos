import useDialogFocus from "../../hooks/useDialogFocus";
import React, { useState, useEffect } from "react";
import {
  CircleNotch
} from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import { captureElementToPng } from "../../utils/exportImage";
import { formatPeso } from "../../utils/themeUtils";
import ReceiptCard from "../shared/ReceiptCard";

import useExitPresence from "../../hooks/useExitPresence";

function getOrNumber(order) {
  const rawShortId = order.id
    ? String(order.id).replace(/^demo-order-|^demo-ord-/, "").slice(-6).toUpperCase()
    : "0000";
  return (
    order.or_number ||
    (rawShortId.startsWith("OR-") || rawShortId.startsWith("RCP-")
      ? rawShortId
      : `OR-${rawShortId}`)
  );
}

function getReceiptFilename(order) {
  const safeOr = (getOrNumber(order) || order.customer_name || "Receipt").replace(
    /[^a-zA-Z0-9_-]/g,
    "_"
  );
  return `Receipt_${safeOr}.png`;
}

export default function InstantReceiptModal({
  order: incomingOrder,
  onClose,
  storeName = "My Store",
  receiptConfig,
  canUndo = false,
  pendingSync = false,
  onUndo,
  showToast
}) {
  const [order, motion] = useExitPresence(incomingOrder);
  const dialogRef = useDialogFocus(Boolean(incomingOrder), ".receipt-btn-close");
  const [isSaving, setIsSaving] = useState(false);
  const elementId = order ? `instant-receipt-${order.id}` : "";

  // Close on Escape key
  useEffect(() => {
    if (!incomingOrder) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [incomingOrder, onClose]);

  if (!order) return null;

  const items = Array.isArray(order.items) ? order.items : [];

  const handlePrint = () => {
    window.print();
  };

  // Save PNG and the send buttons all use the same proven flow: make the picture on tap,
  // then hand it to iPadOS (share sheet, or the image viewer with its Share button).
  const handleDownload = async (appName) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await captureElementToPng(elementId, getReceiptFilename(order), {
        onSuccess: (msg) => {
          if (!showToast) return;
          showToast(appName ? `Picture saved. Open Downloads (top right), tap Share, then ${appName}.` : msg || "Receipt Saved!");
        },
        onError: (err) => {
          if (showToast) showToast("Save failed: " + err, "error");
        }
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="receipt-modal-overlay"
      data-motion={motion}
      inert={motion === "closing"}
      onClick={onClose}
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Sales receipt"
    >
      <div
        className="receipt-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div className="receipt-modal-actions instant-receipt-actions no-print">
          <div className="receipt-success-badge">
            <ButtonIcon name="checkCircle" size={18} color="#059669" />
            <span>{pendingSync ? "Pending sync" : canUndo ? "Sale Completed" : "Official Receipt"}</span>
          </div>

          <div className="receipt-action-btns">
            <button
              type="button"
              className="receipt-btn-action"
              onClick={handlePrint}
              title="Print thermal receipt or Save as PDF"
            >
              <ButtonIcon name="printer" size={14} color="#27272a" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              className="receipt-btn-action"
              onClick={() => handleDownload()}
              disabled={isSaving}
              title="Save full continuous receipt as high-res PNG image"
            >
              {isSaving ? (
                <CircleNotch size={14} weight="bold" className="receipt-spin" />
              ) : (
                <ButtonIcon name="download" size={14} color="#27272a" />
              )}
              <span>{isSaving ? "Saving..." : "Save PNG"}</span>
            </button>
          </div>

          {/* Close sits outside the button row so extra actions can never push it off-screen. */}
          <button
            type="button"
            className="receipt-btn-close"
            onClick={onClose}
            aria-label="Close receipt"
            title="Close (Esc)"
          >
            <ButtonIcon name="x" size={16} color="#71717a" />
          </button>
        </div>

        {/* Scrollable Receipt Container for Long Thermal Receipts */}
        <div className="receipt-scroll-container">
          <ReceiptCard
            id={elementId}
            order={order}
            storeName={storeName}
            receiptConfig={receiptConfig}
          />
        </div>

        {/* ─── Send the receipt picture to the customer ─── */}
        <div className="receipt-send-bar no-print">
          <div className="receipt-send-header">
            <div className="receipt-send-title">
              {isSaving ? (
                <CircleNotch size={13} weight="bold" className="receipt-spin" />
              ) : (
                <ButtonIcon name="paperPlane" size={13} color="#00A3E0" />
              )}
              <span>{isSaving ? "Preparing picture..." : "Send receipt picture:"}</span>
            </div>
          </div>

          <div className="receipt-send-channels receipt-send-channels-3">
            <button
              type="button"
              className="receipt-channel-btn btn-viber"
              onClick={() => handleDownload("Viber")}
              disabled={isSaving}
              title="Send the receipt picture via Viber"
            >
              <ButtonIcon name="chatDots" size={13} color="#7c3aed" />
              <span>Viber</span>
            </button>

            <button
              type="button"
              className="receipt-channel-btn btn-messenger"
              onClick={() => handleDownload("Messenger")}
              disabled={isSaving}
              title="Send the receipt picture via Messenger"
            >
              <ButtonIcon name="messenger" size={13} color="#0866ff" />
              <span>Messenger</span>
            </button>

            <button
              type="button"
              className="receipt-channel-btn btn-share"
              onClick={() => handleDownload()}
              disabled={isSaving}
              title="Share the receipt picture"
            >
              <ButtonIcon name="share" size={13} color="#0d9488" />
              <span>Share</span>
            </button>
          </div>
        </div>

        {/* Dismiss / Footer Button Row */}
        <div className="receipt-footer-btn-row no-print">
          <div className="receipt-footer-summary">
            <span>{items.length} Line {items.length === 1 ? "Item" : "Items"}</span>
            <strong>Total: {formatPeso(order.total || 0)}</strong>
          </div>
          <div className="receipt-footer-btn-group">
            {canUndo && onUndo && (
              <button
                type="button"
                className="receipt-undo-sale-btn"
                onClick={() => onUndo(order.id)}
                title="Undo this checkout and restore items to cart"
              >
                <ButtonIcon name="arrowClockwise" size={14} color="#27272a" />
                <span>Undo Checkout</span>
              </button>
            )}
            <button
              type="button"
              className="receipt-new-sale-btn"
              onClick={onClose}
            >
              <ButtonIcon name="check" size={15} color="#ffffff" />
              <span>{canUndo ? "Done / Next Transaction" : "Close Receipt"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
