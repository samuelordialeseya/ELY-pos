import React, { useEffect, useCallback, useMemo } from "react";
import useDialogFocus from "../../hooks/useDialogFocus";
import ButtonIcon from "../common/ButtonIcon";
import { X, Backspace } from "@phosphor-icons/react";
import { computeItemSubtotal, isWeightUnit } from "../../utils/moneyUtils";
import useExitPresence from "../../hooks/useExitPresence";

export default function WeightKeypadModal({
  product: incomingProduct,
  qtyStr: incomingQty,
  setQtyStr,
  isEditingCartItem: editing = false,
  weightOnlyMode = false,
  onAllowZeroWeight,
  onClose,
  onConfirm
}) {
  const content = useMemo(() => incomingProduct ? {
    product: incomingProduct,
    qtyStr: incomingQty,
    isEditingCartItem: editing
  } : null, [incomingProduct, incomingQty, editing]);
  const [visible, motion] = useExitPresence(content);
  const { product, qtyStr, isEditingCartItem } = visible ?? {};
  const keypadRef = useDialogFocus(Boolean(incomingProduct));

  const isKg = isWeightUnit(product?.unit);
  const inputIsKg = isWeightUnit(incomingProduct?.unit);
  const parsedQty = parseFloat(qtyStr) || 0;
  const subtotal = computeItemSubtotal(product?.price || 0, parsedQty);
  const hasRequestedHint =
    !weightOnlyMode &&
    product?.requested_qty !== undefined &&
    product?.requested_qty !== null;

  const handleNumpad = useCallback((action) => {
    if (action === "clear") {
      setQtyStr("");
      return;
    }
    if (action === "backspace") {
      setQtyStr(prev => prev.slice(0, -1));
      return;
    }
    if (action === ".") {
      if (!inputIsKg) return; // Integer counts only for piece/pack items
      setQtyStr(prev => (prev.includes(".") ? prev : (prev === "" ? "0." : prev + ".")));
      return;
    }
    // Digit key '0'-'9'
    setQtyStr(prev => {
      if (prev === "0" && action !== ".") return action;
      if (prev.includes(".") && prev.split(".")[1].length >= 3) return prev; // max 3 decimals for scales
      if (prev.length >= 7) return prev;
      return prev + action;
    });
  }, [inputIsKg, setQtyStr]);

  // Support physical numpad/keyboard input when modal is open
  useEffect(() => {
    if (!incomingProduct) return;
    const handleKeyDown = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        handleNumpad(e.key);
      } else if (e.key === ".") {
        e.preventDefault();
        handleNumpad(".");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleNumpad("backspace");
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Enter" && parsedQty > 0 && !e.target.closest?.("button")) {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [incomingProduct, handleNumpad, onClose, onConfirm, parsedQty]);

  if (!product) return null;

  const handlePreset = (val) => {
    setQtyStr(String(val));
  };

  const kgPresets = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 5.0];
  const pcsPresets = [1, 2, 3, 4, 5, 6, 10, 12];

  return (
    <div className="weighin-modal-overlay" data-motion={motion} inert={motion === "closing"} onClick={onClose}>
      <div
        className="weighin-modal-content"
        ref={keypadRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Enter quantity for ${product.name}`}
        onClick={e => e.stopPropagation()}
      >
        <div className="weighin-header">
          <div className="weighin-title-group">
            <span className="weighin-cat-badge">
              {weightOnlyMode
                ? "Pre-Order Request"
                : isEditingCartItem
                  ? "Edit Cart Quantity"
                  : (product.category || "Produce")}
            </span>
            <h3 className="weighin-prod-name">{product.name}</h3>
            {weightOnlyMode ? (
              <p className="weighin-rate">Unit: {product.unit} (weight only · no price)</p>
            ) : (
              <p className="weighin-rate">₱{Number(product.price || 0).toFixed(2)} / {product.unit}</p>
            )}
            {hasRequestedHint && (
              <span className="weighin-requested-hint">
                Pre-order requested:{" "}
                <strong>
                  {Number(product.requested_qty) > 0
                    ? `${product.requested_qty} ${product.unit}`
                    : "To Weigh"}
                </strong>
              </span>
            )}
          </div>
          <button 
            type="button" 
            className="weighin-close-btn" 
            onClick={onClose}
            aria-label="Close weigh-in dialog"
          >
            <X size={20} weight="bold" />
          </button>
        </div>

        <div className="weighin-display-card" role="status" aria-atomic="true">
          <div className="weighin-display-left">
            <span className="weighin-display-label">
              {weightOnlyMode ? `Requested (${product.unit || "unit"})` : `Quantity (${product.unit || "unit"})`}
            </span>
            <div className="weighin-display-value">
              <span className="weighin-num">
                {qtyStr || (isKg ? "0.000" : "0")}
              </span>
              <span className="weighin-unit">{product.unit}</span>
            </div>
          </div>
          {!weightOnlyMode && (
            <div className="weighin-display-right">
              <span className="weighin-display-label">Subtotal</span>
              <span className="weighin-subtotal">
                ₱{subtotal.toFixed(2)}
              </span>
            </div>
          )}
        </div>

        {/* Quick Presets */}
        <div className="weighin-presets-section">
          <span className="weighin-presets-label">Quick Presets</span>
          <div className="weighin-presets-grid">
            {isKg ? (
              kgPresets.map(val => (
                <button
                  key={val}
                  type="button"
                  className={`weighin-preset-chip ${parseFloat(qtyStr) === val ? "active" : ""}`}
                  aria-pressed={parsedQty === val}
                  onClick={() => handlePreset(val)}
                >
                  {val} kg
                </button>
              ))
            ) : (
              pcsPresets.map(val => (
                <button
                  key={val}
                  type="button"
                  className={`weighin-preset-chip ${parseFloat(qtyStr) === val ? "active" : ""}`}
                  aria-pressed={parsedQty === val}
                  onClick={() => handlePreset(val)}
                >
                  {val} {product.unit}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Touch Numpad */}
        <div className="weighin-numpad-grid">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0"].map(digit => (
            <button
              key={digit}
              type="button"
              className="weighin-key-btn"
              disabled={digit === "." && !isKg}
              onClick={() => handleNumpad(digit)}
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            className="weighin-key-btn weighin-key-backspace"
            onClick={() => handleNumpad("backspace")}
            aria-label="Backspace"
          >
            <Backspace size={22} weight="bold" />
          </button>
        </div>

        <div className="weighin-actions">
          <button
            type="button"
            className="weighin-clear-btn"
            onClick={() => handleNumpad("clear")}
          >
            Clear
          </button>
          {weightOnlyMode && isKg && onAllowZeroWeight && (
            <button
              type="button"
              className="weighin-toweigh-btn"
              onClick={onAllowZeroWeight}
              title="Add item without weight (weigh later on Thursday)"
            >
              To Weigh
            </button>
          )}
          <button
            type="button"
            className={`weighin-confirm-btn${!parsedQty || parsedQty <= 0 ? " disabled" : ""}`}
            onClick={onConfirm}
            disabled={!parsedQty || parsedQty <= 0}
          >
            <ButtonIcon
              name="check"
              size={18}
              color={!parsedQty || parsedQty <= 0 ? "#94a3b8" : "#ffffff"}
            />
            <span style={{ color: !parsedQty || parsedQty <= 0 ? "#94a3b8" : "#ffffff", WebkitTextFillColor: !parsedQty || parsedQty <= 0 ? "#94a3b8" : "#ffffff" }}>
              {weightOnlyMode
                ? `${isEditingCartItem ? "Update" : "Add"} ${parsedQty > 0 ? `${parsedQty} ${product.unit}` : product.unit}`
                : `${
                    product.needs_weighing
                      ? "Confirm Weight"
                      : isEditingCartItem
                        ? "Update Cart"
                        : "Add to Cart"
                  } · ₱${subtotal.toFixed(2)}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
