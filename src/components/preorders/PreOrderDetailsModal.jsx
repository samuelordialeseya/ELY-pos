import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CalendarBlank, ClipboardText, MapPin, Storefront, Truck, X } from "@phosphor-icons/react";
import useExitPresence from "../../hooks/useExitPresence";
import { isDeliveryOrder } from "../../utils/moneyUtils";

export default function PreOrderDetailsModal({ order, formatDate, onClose }) {
  const [visibleOrder, motion] = useExitPresence(order);
  const dialogRef = useRef(null);
  const titleId = useId();
  const isVisible = Boolean(visibleOrder);

  useLayoutEffect(() => {
    if (!isVisible) return;
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [isVisible]);

  if (!visibleOrder) return null;

  const isDelivery = isDeliveryOrder(visibleOrder);
  const isFulfilled = visibleOrder.status === "fulfilled";
  const items = Array.isArray(visibleOrder.items) ? visibleOrder.items : [];

  return createPortal(
    <dialog
      ref={dialogRef}
      className="confirm-modal-overlay preorder-detail-overlay"
      data-motion={motion}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (order) onClose();
      }}
      onClick={(event) => {
        if (order && event.target === event.currentTarget) onClose();
      }}
    >
      <article className="confirm-modal-card preorder-detail-card" inert={!order}>
        <header className="preorder-detail-header">
          <div className="preorder-detail-title">
            <span className="preorder-detail-mark" aria-hidden="true"><ClipboardText size={24} weight="duotone" /></span>
            <div>
              <p>Pre-order details</p>
              <h2 id={titleId}>{visibleOrder.customer_name || "Customer"}</h2>
            </div>
          </div>
          <div className="preorder-detail-header-actions">
            <span className={`preorder-status-pill ${isFulfilled ? "status-fulfilled" : "status-pending"}`}>
              {isFulfilled ? "Fulfilled" : "Pending"}
            </span>
            <button type="button" className="confirm-modal-close" onClick={onClose} aria-label="Close pre-order details">
              <X size={18} weight="bold" />
            </button>
          </div>
        </header>

        <div className="preorder-detail-body">
          <dl className="preorder-detail-meta">
            <div className="preorder-detail-tile">
              <dt><CalendarBlank size={16} weight="bold" aria-hidden="true" /> Scheduled for</dt>
              <dd>{formatDate(visibleOrder.target_date)}</dd>
            </div>
            <div className="preorder-detail-tile">
              <dt>{isDelivery ? <Truck size={16} weight="bold" aria-hidden="true" /> : <Storefront size={16} weight="bold" aria-hidden="true" />} Fulfillment</dt>
              <dd>{isDelivery ? "Delivery" : "Walk-in"}</dd>
            </div>
            {isDelivery && visibleOrder.address && (
              <div className="preorder-detail-tile preorder-detail-wide">
                <dt><MapPin size={16} weight="bold" aria-hidden="true" /> Delivery address</dt>
                <dd>{visibleOrder.address}</dd>
              </div>
            )}
            {visibleOrder.delivery_notes && (
              <div className="preorder-detail-tile preorder-detail-wide preorder-detail-note">
                <dt>Delivery notes</dt>
                <dd>{visibleOrder.delivery_notes}</dd>
              </div>
            )}
          </dl>

          <div className="preorder-detail-items-panel">
            <table className="preorder-detail-items">
              <caption>Items ({items.length})</caption>
              <thead>
                <tr><th scope="col">Product</th><th scope="col">Requested</th></tr>
              </thead>
              <tbody>
                {items.map((item, index) => {
                  const quantity = Number(item.requested_qty ?? item.quantity) || 0;
                  return (
                    <tr key={item.cartId || `${item.name}-${index}`}>
                      <td>{item.name}</td>
                      <td>
                        <span className={`preorder-detail-quantity${quantity <= 0 ? " needs-weighing" : ""}`}>
                          {quantity > 0 ? `${quantity} ${item.unit}` : `To Weigh (${item.unit})`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {items.length === 0 && <tr><td colSpan={2}>No items recorded</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </article>
    </dialog>,
    document.body
  );
}
