import useDialogFocus from "../../hooks/useDialogFocus";
import React, { useEffect, useId, useMemo } from "react";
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
  onConfirm,
  onCancel
}) {
  const content = useMemo(() => isOpen ? { title, message } : null, [isOpen, title, message]);
  const [visible, motion] = useExitPresence(content);
  const dialogRef = useDialogFocus(isOpen, ".btn-confirm-cancel");
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onCancel?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel]);

  if (!visible) return null;

  return createPortal(
    <div
      className="confirm-modal-overlay"
      data-motion={motion}
      inert={motion === "closing"}
      onClick={onCancel}
      ref={dialogRef}
      tabIndex={-1}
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
