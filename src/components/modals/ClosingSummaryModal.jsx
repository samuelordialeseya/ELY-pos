import useDialogFocus from "../../hooks/useDialogFocus";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Receipt, CircleNotch } from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import { captureElementToPng } from "../../utils/exportImage";
import { formatPeso } from "../../utils/themeUtils";

import useExitPresence from "../../hooks/useExitPresence";

const Z_READING_ELEMENT_ID = "z-reading-sheet";

/**
 * End-of-Day Z-Reading closing summary modal.
 * Displays gross sales, fulfillment totals, and item breakdown with print, 2x PNG export, and share actions.
 */
export default function ClosingSummaryModal({
  summary: incomingSummary,
  storeName = "My Store",
  isDemoMode = false,
  showToast,
  onClose
}) {
  const [summary, motion] = useExitPresence(incomingSummary);
  const dialogRef = useDialogFocus(Boolean(incomingSummary), ".receipt-btn-close");
  const isOpen = Boolean(incomingSummary);
  const [isSaving, setIsSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!summary) return null;

  const {
    rangeLabel = "Today",
    generatedAt = "",
    revenue = 0,
    txCount = 0,
    avg = 0,
    itemsSold = 0,
    walkInCount = 0,
    walkInRevenue = 0,
    deliveryCount = 0,
    deliveryRevenue = 0,
    deliveredCount = 0,
    pendingDeliveryCount = 0,
    firstSaleTime = "",
    lastSaleTime = "",
    itemBreakdown = []
  } = summary;

  const reportName = summary.provisional ? "Unverified Sales Preview" : summary.isPeriod ? "Sales Summary" : "Z-Reading";
  const reportTitle = summary.provisional || summary.isPeriod ? reportName.toUpperCase() : "END-OF-DAY Z-READING";
  const shiftWindow =
    firstSaleTime && lastSaleTime
      ? firstSaleTime === lastSaleTime
        ? firstSaleTime
        : `${firstSaleTime} – ${lastSaleTime}`
      : txCount > 0
        ? "Recorded"
        : "No sales";

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const safeLabel = String(rangeLabel).replace(/[^a-zA-Z0-9_-]/g, "_");
      await captureElementToPng(
        Z_READING_ELEMENT_ID,
        `${summary.provisional ? "UnverifiedPreview" : summary.isPeriod ? "SalesSummary" : "ZReading"}_${safeLabel}_${new Date().toISOString().slice(0, 10)}.png`,
        {
          onSuccess: (msg) => {
            if (showToast) showToast(msg || `${reportName} Saved!`);
          },
          onError: (err) => {
            if (showToast) showToast("Save failed: " + err, "error");
          }
        }
      );
    } finally {
      setIsSaving(false);
    }
  };

  const buildSummaryText = () => {
    const itemLines =
      itemBreakdown.length > 0
        ? itemBreakdown
            .map(
              (it) =>
                `• ${it.name}: ${it.qty} ${it.unit} = ${formatPeso(it.revenue)}`
            )
            .join("\n")
        : "No items sold in this period.";

    return [
      `${storeName.toUpperCase()}`,
      isDemoMode ? "[DEMO SANDBOX REPORT]" : "",
      reportTitle,
      `Period: ${rangeLabel}`,
      generatedAt ? `Generated: ${generatedAt}` : "",
      "================================",
      `GROSS SALES: ${formatPeso(revenue)}`,
      `Transactions: ${txCount}`,
      `Avg Ticket: ${formatPeso(avg)}`,
      `Units Sold: ${itemsSold}`,
      summary.isPeriod ? "" : `Shift Window: ${shiftWindow}`,
      "--------------------------------",
      "FULFILLMENT SUMMARY",
      `Walk-In (${walkInCount}): ${formatPeso(walkInRevenue)}`,
      `Delivery (${deliveryCount}): ${formatPeso(deliveryRevenue)}`,
      deliveryCount > 0
        ? `  Delivered: ${deliveredCount} · Pending: ${pendingDeliveryCount}`
        : "",
      "--------------------------------",
      `ITEMS SOLD (${itemBreakdown.length})`,
      itemLines,
      "================================",
      "Prepared by: ________________",
      "Checked by:  ________________"
    ]
      .filter(Boolean)
      .join("\n");
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildSummaryText());
      setCopied(true);
      if (showToast) showToast(`${reportName} copied!`);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy Z-Reading:", err);
    }
  };

  const handleNativeShare = async () => {
    const text = buildSummaryText();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${storeName} ${reportName} (${rangeLabel})`,
          text
        });
        if (showToast) showToast(`${reportName} shared!`);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Share error:", err);
        }
      }
    } else {
      await handleCopyText();
    }
  };

  const handleSendWhatsApp = () => {
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(buildSummaryText())}`;
    if (showToast) showToast("Opening WhatsApp...");
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSendViber = () => {
    const viberUrl = `viber://forward?text=${encodeURIComponent(buildSummaryText())}`;
    if (showToast) showToast("Opening Viber...");
    window.location.href = viberUrl;
  };

  const handleSendEmail = () => {
    const subject = `${storeName} ${reportName} — ${rangeLabel}`;
    const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildSummaryText())}`;
    if (showToast) showToast("Opening Mail app...");
    window.location.href = mailto;
  };

  return createPortal(
    <div
      className="receipt-modal-overlay"
      data-motion={motion}
      inert={motion === "closing"}
      onClick={onClose}
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={reportTitle}
    >
      <div
        className="receipt-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="receipt-modal-actions closing-summary-actions no-print">
          <div className="receipt-success-badge">
            <Receipt size={18} weight="fill" />
            <span>{summary.isPeriod || summary.provisional ? reportName : "Closing Summary"}</span>
          </div>
          <button
            type="button"
            className="receipt-btn-close"
            onClick={onClose}
            aria-label={`Close ${reportName}`}
            title="Close (Esc)"
          >
            <ButtonIcon name="x" size={14} color="#71717a" />
          </button>

          <div className="receipt-action-btns">
            <button
              type="button"
              className="receipt-btn-action"
              onClick={handlePrint}
              title={`Print ${reportName} or Save as PDF`}
            >
              <ButtonIcon name="printer" size={14} color="#27272a" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              className="receipt-btn-action"
              onClick={handleDownload}
              disabled={isSaving}
              title={`Save ${reportName} as PNG image`}
            >
              {isSaving ? (
                <CircleNotch size={14} weight="bold" className="receipt-spin" />
              ) : (
                <ButtonIcon name="download" size={14} color="#27272a" />
              )}
              <span>{isSaving ? "Saving..." : "Save PNG"}</span>
            </button>
            <button
              type="button"
              className={`receipt-btn-action ${copied ? "receipt-btn-copied" : ""}`}
              onClick={handleCopyText}
              title={`Copy ${reportName} summary to clipboard`}
            >
              <ButtonIcon
                name={copied ? "check" : "copy"}
                size={14}
                color={copied ? "#ffffff" : "#27272a"}
              />
              <span>{copied ? "Copied!" : "Copy"}</span>
            </button>
            {typeof navigator !== "undefined" && navigator.share && (
              <button
                type="button"
                className="receipt-btn-action"
                onClick={handleNativeShare}
                title={`Share ${reportName}`}
              >
                <ButtonIcon name="share" size={14} color="#00A3E0" />
                <span>Share</span>
              </button>
            )}
          </div>
        </div>

        <div className="receipt-scroll-container">
          <div id={Z_READING_ELEMENT_ID} className="receipt-thermal-paper z-reading-paper">
            <div className="receipt-head-center">
              <h2 className="receipt-store-title">{storeName.toUpperCase()}</h2>
              {isDemoMode && (
                <p className="receipt-store-meta">DEMO SANDBOX REPORT</p>
              )}
              <div className="receipt-divider-dash" />
              <div className="receipt-doc-title">{reportTitle}</div>
              {summary.provisional && <p>Sync and review pending sales before closing.</p>}
            </div>

            <div className="receipt-meta-grid">
              <div className="meta-line">
                <span>Period:</span>
                <strong>{rangeLabel}</strong>
              </div>
              {generatedAt && (
                <div className="meta-line">
                  <span>Generated:</span>
                  <span>{generatedAt}</span>
                </div>
              )}
              {!summary.isPeriod && (
                <div className="meta-line">
                  <span>Shift Window:</span>
                  <span>{shiftWindow}</span>
                </div>
              )}
            </div>

            <div className="receipt-divider-solid" />

            <div className="receipt-totals-area">
              <div className="totals-row total-bold">
                <span>GROSS SALES:</span>
                <span>{formatPeso(revenue)}</span>
              </div>
              <div className="totals-row">
                <span>Transactions:</span>
                <span>{txCount}</span>
              </div>
              <div className="totals-row">
                <span>Avg. Order Value:</span>
                <span>{formatPeso(avg)}</span>
              </div>
              <div className="totals-row">
                <span>Total Units Sold:</span>
                <span>{itemsSold}</span>
              </div>
            </div>

            <div className="receipt-divider-dash" />

            <div className="z-reading-section-label">FULFILLMENT BREAKDOWN</div>
            <div className="receipt-totals-area">
              <div className="totals-row">
                <span>Walk-In ({walkInCount})</span>
                <span>{formatPeso(walkInRevenue)}</span>
              </div>
              <div className="totals-row">
                <span>Delivery ({deliveryCount})</span>
                <span>{formatPeso(deliveryRevenue)}</span>
              </div>
              {deliveryCount > 0 && (
                <div className="meta-line z-reading-sub-note">
                  <span>Delivery Status:</span>
                  <span>
                    {deliveredCount} Delivered · {pendingDeliveryCount} Pending
                  </span>
                </div>
              )}
            </div>

            <div className="receipt-divider-dash" />

            <div className="z-reading-section-label">
              ITEMS SOLD ({itemBreakdown.length})
            </div>
            <div className="receipt-items-table">
              <div className="receipt-item-header">
                <span className="col-desc">ITEM</span>
                <span className="col-qty">QTY</span>
                <span className="col-sub">SALES</span>
              </div>
              <div className="receipt-divider-dash" />
              {itemBreakdown.length === 0 ? (
                <div className="z-reading-empty-items">
                  No completed transactions in this period.
                </div>
              ) : (
                itemBreakdown.map((item) => (
                  <div key={item.name} className="z-reading-item-row">
                    <span className="col-desc">{item.name}</span>
                    <span className="col-qty">
                      {item.qty} {item.unit}
                    </span>
                    <span className="col-sub">{formatPeso(item.revenue)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="receipt-divider-solid" />

            <div className="z-reading-signoff">
              <div className="z-reading-sign-line">
                <span>Prepared by:</span>
                <span>___________________</span>
              </div>
              <div className="z-reading-sign-line">
                <span>Checked by:</span>
                <span>___________________</span>
              </div>
            </div>

            <div className="receipt-foot-center">
              <p className="foot-small">ELY.pos v2 · {summary.isPeriod || summary.provisional ? reportName : "End-of-Shift Report"}</p>
            </div>
          </div>
        </div>

        <div className="receipt-send-bar no-print">
          <div className="receipt-send-header">
            <div className="receipt-send-title">
              <ButtonIcon name="paperPlane" size={13} color="#00A3E0" />
              <span>Share {reportName}:</span>
            </div>
          </div>
          <div className="receipt-send-channels">
            <button
              type="button"
              className="receipt-channel-btn btn-viber"
              onClick={handleSendViber}
              title={`Share ${reportName} via Viber`}
            >
              <ButtonIcon name="chatDots" size={13} color="#7c3aed" />
              <span>Viber</span>
            </button>
            <button
              type="button"
              className="receipt-channel-btn btn-whatsapp"
              onClick={handleSendWhatsApp}
              title={`Share ${reportName} via WhatsApp`}
            >
              <ButtonIcon name="whatsapp" size={13} color="#16a34a" />
              <span>WhatsApp</span>
            </button>
            <button
              type="button"
              className="receipt-channel-btn btn-email"
              onClick={handleSendEmail}
              title={`Share ${reportName} via Email`}
            >
              <ButtonIcon name="envelope" size={13} color="#475569" />
              <span>Email</span>
            </button>
          </div>
        </div>

        <div className="receipt-footer-btn-row no-print">
          <div className="receipt-footer-summary">
            <span>{txCount} {txCount === 1 ? "Sale" : "Sales"}</span>
            <strong>Total: {formatPeso(revenue)}</strong>
          </div>
          <div className="receipt-footer-btn-group">
            <button
              type="button"
              className="receipt-new-sale-btn"
              onClick={onClose}
            >
              <ButtonIcon name="check" size={15} color="#ffffff" />
              <span>Close Summary</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
