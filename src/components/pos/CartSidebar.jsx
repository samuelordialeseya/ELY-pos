import React, { useRef, useState } from "react";
import ButtonIcon from "../common/ButtonIcon";
import {
  ShoppingCart,
  X,
  CheckCircle,
  Minus,
  Plus,
  PencilSimple,
  Truck,
  CaretUp,
  CaretDown
} from "@phosphor-icons/react";
import { formatPeso } from "../../utils/themeUtils";
import { computeCartTotal, isWeightUnit } from "../../utils/moneyUtils";
import ConfirmModal from "../shared/ConfirmModal";

export default function CartSidebar({
  cart = [],
  customer = "",
  setCustomer,
  address = "",
  setAddress,
  deliveryNotes = "",
  setDeliveryNotes,
  activePreOrder = null,
  onDetachPreOrder,
  receiptConfig,
  onEditItem,
  onStepItemQty,
  onRemoveItem,
  onClearCart,
  onCheckout,
  isCheckingOut = false
}) {
  // Expandable bottom cart drawer state for iPad Portrait (<=900px) & Mobile
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [pendingDeleteItem, setPendingDeleteItem] = useState(null);
  const [showWeighPrompt, setShowWeighPrompt] = useState(false);
  const checkoutRef = useRef(null);
  const [showDeliveryNotes, setShowDeliveryNotes] = useState(false);
  const [showCustomerDetails, setShowCustomerDetails] = useState(false);

  const totalAmount = computeCartTotal(cart);
  const unweighedItems = cart.filter(
    (item) => item.needs_weighing || !(Number(item.quantity) > 0)
  );
  const unweighedCount = unweighedItems.length;
  const firstUnweighed = unweighedItems[0];
  const trimmedAddress = address.trim();
  const isDelivery = Boolean(
    trimmedAddress &&
      trimmedAddress.toLowerCase() !== "walk-in" &&
      trimmedAddress.toLowerCase() !== "walk in"
  );

  const handleCheckoutClick = async () => {
    if (firstUnweighed) {
      setShowWeighPrompt(true);
      return;
    }
    setIsMobileCartOpen(false);
    setShowCustomerDetails(false);
    setShowDeliveryNotes(false);
    await onCheckout();
  };

  const handleConfirmClear = () => {
    setShowClearConfirm(false);
    setIsMobileCartOpen(false);
    setShowCustomerDetails(false);
    setShowDeliveryNotes(false);
    onClearCart();
  };

  const handleConfirmDeleteItem = () => {
    if (!pendingDeleteItem) return;
    const targetId = pendingDeleteItem.cartId;
    setPendingDeleteItem(null);
    onRemoveItem?.(targetId);
  };

  return (
    <>
      {isMobileCartOpen && (
        <div
          className="mobile-cart-backdrop"
          onClick={() => setIsMobileCartOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`bill-sidebar ${
          isMobileCartOpen ? "mobile-cart-expanded" : ""
        }`}
      >
        <div className="bill-header">
          <div className="bill-header-top">
            <div className="bill-title-wrap">
              <ShoppingCart size={18} className="bill-cart-icon" />
              <h3>Current Order</h3>
            </div>
            <div className="bill-header-badges">
              {isDelivery && (
                <span
                  className="cart-count-badge badge-delivery-mode"
                  title="Order will be logged as a Delivery"
                >
                  <Truck size={12} weight="bold" />
                  <span>Delivery</span>
                </span>
              )}
              <span className="cart-count-badge">
                {cart.length} {cart.length === 1 ? "item" : "items"}
              </span>
              <button
                type="button"
                className="btn-close-mobile-cart"
                onClick={() => setIsMobileCartOpen(false)}
                aria-label="Collapse cart drawer"
                title="Collapse cart drawer"
              >
                <CaretDown size={16} weight="bold" />
              </button>
            </div>
          </div>

          {activePreOrder && (
            <div className="cart-preorder-banner">
              <div className="cart-preorder-banner-info">
                <strong>Pre-Order · {activePreOrder.customer_name}</strong>
                <span>
                  {unweighedCount > 0
                    ? `${unweighedCount} ${unweighedCount === 1 ? "item" : "items"} to weigh`
                    : "All items weighed"}
                </span>
              </div>
              {onDetachPreOrder && (
                <button
                  type="button"
                  className="btn-detach-preorder"
                  onClick={onDetachPreOrder}
                  title="Unlink pre-order from cart"
                >
                  Unlink
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            className="cart-customer-toggle"
            aria-expanded={showCustomerDetails}
            aria-controls="cart-customer-inputs"
            onClick={() => setShowCustomerDetails((open) => !open)}
          >
            <span>{customer.trim() || "Customer details"}</span>
            {isDelivery && <span className="cart-customer-address">{trimmedAddress}</span>}
            <CaretDown size={13} weight="bold" aria-hidden="true" />
          </button>
          <div id="cart-customer-inputs" className="cart-customer-disclosure" data-open={showCustomerDetails}>
            <div className="bill-customer-inputs">
              <input
                aria-label="Customer name"
                placeholder="Customer Name (optional)"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className="customer-input"
              />
              {receiptConfig?.show_address_field !== false && (
                <>
                  <input
                    aria-label="Delivery address"
                    placeholder="Address (e.g. Phase 4, or leave blank for Walk-in)"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="customer-input"
                  />
                  {isDelivery && setDeliveryNotes && (
                    <div className="cart-delivery-notes">
                      <button
                        type="button"
                        aria-expanded={showDeliveryNotes}
                        aria-controls="cart-delivery-notes-input"
                        onClick={() => setShowDeliveryNotes(open => !open)}
                      >
                        <CaretDown size={12} weight="bold" aria-hidden="true" />
                        Delivery notes
                        {deliveryNotes.trim() && <span className="cart-delivery-notes-status">Added</span>}
                      </button>
                      <div className="workspace-disclosure" data-open={showDeliveryNotes} inert={!showDeliveryNotes}>
                        <div>
                          <input
                            id="cart-delivery-notes-input"
                            aria-label="Delivery notes or landmarks"
                            placeholder="Landmarks or instructions"
                            value={deliveryNotes}
                            onChange={(e) => setDeliveryNotes(e.target.value)}
                            className="customer-input"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="bill-items">
          {cart.length === 0 ? (
            <div className="cart-empty-state">
              <ShoppingCart size={38} className="cart-empty-icon" />
              <h4>Cart is empty</h4>
              <p>
                Tap products or enter scale weights to build this customer
                order.
              </p>
            </div>
          ) : (
            cart.map((item) => {
              const isKg = isWeightUnit(item.unit);
              const needsWeigh = Boolean(item.needs_weighing || !(Number(item.quantity) > 0));
              return (
                <div
                  key={item.cartId}
                  className={`bill-row ${needsWeigh ? "is-needs-weighing" : ""}`}
                >
                  <div className="bill-row-top">
                    <strong className="bill-item-title" title={item.name}>
                      {item.name}
                    </strong>
                    <div className="bill-row-top-right">
                      <span className="bill-item-price">
                        {formatPeso(item.subtotal)}
                      </span>
                      <button
                        type="button"
                        className="btn-remove-item"
                        onClick={() => setPendingDeleteItem(item)}
                        title={`Remove ${item.name}`}
                        aria-label={`Remove ${item.name} from cart`}
                      >
                        <ButtonIcon name="x" size={14} color="#ef4444" />
                      </button>
                    </div>
                  </div>
                  <div className="bill-row-bottom">
                    <div className="bill-rate-wrap">
                      <span className="bill-item-rate">
                        {formatPeso(item.price)} / {item.unit}
                      </span>
                      {item.missing_catalog_price && (
                        <span className="bill-missing-price-tag">No catalog price</span>
                      )}
                    </div>
                    <div className="bill-qty-controls">
                      {!isKg && onStepItemQty && (
                        <button
                          type="button"
                          className="qty-step-btn"
                          onClick={() => {
                            if (item.quantity <= 1) {
                              setPendingDeleteItem(item);
                            } else {
                              onStepItemQty(item.cartId, -1);
                            }
                          }}
                          title="Decrease quantity by 1"
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          <Minus size={12} weight="bold" />
                        </button>
                      )}
                      <button
                        type="button"
                        className={`bill-item-qty-badge ${needsWeigh ? "badge-needs-weigh" : ""}`}
                        onClick={() => onEditItem && onEditItem(item)}
                        title="Tap to enter actual scale weight"
                      >
                        <span>
                          {needsWeigh
                            ? item.requested_qty > 0
                              ? `Weigh (${item.requested_qty} ${item.unit})`
                              : "Tap to Weigh"
                            : (
                              <>
                                {item.quantity}{" "}
                                <span className="qty-unit">{item.unit}</span>
                              </>
                            )}
                        </span>
                        {onEditItem && (
                          <PencilSimple
                            size={11}
                            weight="bold"
                            className="qty-edit-icon"
                          />
                        )}
                      </button>
                      {!isKg && onStepItemQty && (
                        <button
                          type="button"
                          className="qty-step-btn"
                          onClick={() => onStepItemQty(item.cartId, 1)}
                          title="Increase quantity by 1"
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          <Plus size={12} weight="bold" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="bill-footer">
          {/* Portrait iPad & Mobile Expand/Collapse Toggle Bar */}
          <button
            type="button"
            className="mobile-cart-toggle-pill"
            onClick={() => setIsMobileCartOpen((prev) => !prev)}
            aria-expanded={isMobileCartOpen}
          >
            <ShoppingCart size={15} weight="bold" />
            <span>
              {cart.length} {cart.length === 1 ? "Item" : "Items"}
              {customer.trim() ? ` · ${customer.trim()}` : " · Review / Info"}
            </span>
            {isMobileCartOpen ? (
              <CaretDown size={14} weight="bold" />
            ) : (
              <CaretUp size={14} weight="bold" />
            )}
          </button>

          <div className="total-line">
            <span className="total-label">Total Amount</span>
            <span className="total-val">{formatPeso(totalAmount)}</span>
          </div>
          <div className="bill-footer-buttons">
            <button
              type="button"
              className="btn-clear-cart"
              onClick={() => setShowClearConfirm(true)}
              disabled={cart.length === 0}
              title="Clear current cart"
            >
              Clear
            </button>
            <div
              ref={checkoutRef}
              role="button"
              tabIndex={cart.length === 0 || isCheckingOut ? -1 : 0}
              aria-disabled={cart.length === 0 || isCheckingOut}
              className={`btn-checkout${cart.length === 0 || isCheckingOut ? " disabled" : ""}`}
              onClick={cart.length === 0 || isCheckingOut ? undefined : handleCheckoutClick}
              onKeyDown={(e) => {
                if (cart.length === 0 || isCheckingOut) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleCheckoutClick();
                }
              }}
            >
              <ButtonIcon
                name="checkCircle"
                size={18}
                color={cart.length === 0 || isCheckingOut ? "#94a3b8" : "#ffffff"}
              />
              {isCheckingOut ? (
                <span>Processing...</span>
              ) : (
                <>
                  <span className="checkout-label-full">Complete Transaction</span>
                  <span className="checkout-label-compact">Checkout</span>
                </>
              )}
            </div>
          </div>
        </div>
      </aside>

      <ConfirmModal
        isOpen={showWeighPrompt && Boolean(firstUnweighed)}
        title="Items Still Need Weighing"
        message={unweighedCount === 1
          ? `Weigh ${firstUnweighed.name} before checking out.`
          : `${unweighedCount} items still need weighing before checkout. Start with ${firstUnweighed?.name || "the first item"}.`}
        confirmLabel="Weigh Now"
        cancelLabel="Okay"
        variant="primary"
        iconVariant="danger"
        autoFocusCancel
        onConfirm={() => {
          setShowWeighPrompt(false);
          onEditItem(firstUnweighed);
        }}
        onCancel={() => {
          setShowWeighPrompt(false);
          checkoutRef.current?.focus({ preventScroll: true });
        }}
      />

      <ConfirmModal
        isOpen={showClearConfirm}
        title="Clear Current Order?"
        message={`Remove all ${cart.length} ${
          cart.length === 1 ? "item" : "items"
        } and reset customer details from the active cart?`}
        confirmLabel="Clear Cart"
        cancelLabel="Keep Items"
        variant="danger"
        onConfirm={handleConfirmClear}
        onCancel={() => setShowClearConfirm(false)}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteItem)}
        title="Delete Item from Cart?"
        message={
          pendingDeleteItem
            ? `Permanently remove "${pendingDeleteItem.name}" (${pendingDeleteItem.quantity} ${
                pendingDeleteItem.unit
              } · ${formatPeso(pendingDeleteItem.subtotal || 0)}) from the current order?`
            : ""
        }
        confirmLabel="Delete Item"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleConfirmDeleteItem}
        onCancel={() => setPendingDeleteItem(null)}
      />
    </>
  );
}
