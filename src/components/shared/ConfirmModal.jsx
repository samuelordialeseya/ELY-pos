import React, { useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { WarningCircle, X } from "@phosphor-icons/react";
import useExitPresence from "../../hooks/useExitPresence";

export default function ConfirmModal({
  isOpen,
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  iconVariant = variant,
  autoFocusCancel = false,
  onConfirm,
  onCancel
}) {
  const content = useMemo(() => isOpen ? { title, message } : null, [isOpen, title, message]);
  const [visible, motion] = useExitPresence(content);
  const cancelRef = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    if (isOpen && autoFocusCancel) cancelRef.current?.focus({ preventScroll: true });
  }, [isOpen, autoFocusCancel]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onCancel?.();
      } else if (e.key === "Enter" && !e.target.closest?.(".confirm-modal-card button")) {
        e.preventDefault();
        onConfirm?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel, onConfirm]);

  if (!visible) return null;

  return createPortal(
    <div
      className="confirm-modal-overlay"
      data-motion={motion}
      inert={motion === "closing"}
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="confirm-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-modal-header">
          <div className={`confirm-modal-icon confirm-icon-${iconVariant}`}>
            <WarningCircle size={22} weight="fill" />
          </div>
          <button
            type="button"
            className="confirm-modal-close"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <div className="confirm-modal-body">
          <h4 id={titleId} className="confirm-modal-title">
            {visible.title}
          </h4>
          <p className="confirm-modal-message">{visible.message}</p>
        </div>

        <div className="confirm-modal-actions">
          <button
            type="button"
            className="btn-confirm-cancel"
            onClick={onCancel}
            ref={cancelRef}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn-confirm-action btn-confirm-${variant}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
