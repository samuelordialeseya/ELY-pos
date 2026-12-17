import useDialogFocus from "../../hooks/useDialogFocus";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Receipt, CircleNotch } from "@phosphor-icons/react";
import ButtonIcon from "../common/ButtonIcon";
import { captureElementToPng } from "../../utils/exportImage";
import { formatPeso } from "../../utils/themeUtils";

import useExitPresence from "../../hooks/useExitPresence";
import usePictureShare from "../../hooks/usePictureShare";

const Z_READING_ELEMENT_ID = "z-reading-sheet";

/**
 * End-of-Day Z-Reading closing summary modal.
 * Displays gross sales, fulfillment totals, and item breakdown with print, PNG export, and picture sharing.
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

  const reportFilePrefix = summary?.provisional ? "UnverifiedPreview" : summary?.isPeriod ? "SalesSummary" : "ZReading";
  const reportFilename = summary
    ? `${reportFilePrefix}_${String(summary.rangeLabel || "Today").replace(/[^a-zA-Z0-9_-]/g, "_")}_${new Date().toISOString().slice(0, 10)}.png`
    : "Report.png";
  const { sharePicture, isPreparing } = usePictureShare({
    elementId: Z_READING_ELEMENT_ID,
    filename: reportFilename,
    source: summary,
    showToast
  });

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
      await captureElementToPng(
        Z_READING_ELEMENT_ID,
        reportFilename,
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
              {isPreparing ? (
                <CircleNotch size={13} weight="bold" className="receipt-spin" />
              ) : (
                <ButtonIcon name="paperPlane" size={13} color="#00A3E0" />
              )}
              <span>{isPreparing ? "Preparing picture..." : `Send ${reportName} picture:`}</span>
            </div>
          </div>
          <div className="receipt-send-channels receipt-send-channels-3">
            <button
              type="button"
              className="receipt-channel-btn btn-viber"
              onClick={() => sharePicture("Viber")}
              disabled={isPreparing}
              title={`Send the ${reportName} picture via Viber`}
            >
              <ButtonIcon name="chatDots" size={13} color="#7c3aed" />
              <span>Viber</span>
            </button>
            <button
              type="button"
              className="receipt-channel-btn btn-messenger"
              onClick={() => sharePicture("Messenger")}
              disabled={isPreparing}
              title={`Send the ${reportName} picture via Messenger`}
            >
              <ButtonIcon name="messenger" size={13} color="#0866ff" />
              <span>Messenger</span>
            </button>
            <button
              type="button"
              className="receipt-channel-btn btn-share"
              onClick={() => sharePicture()}
              disabled={isPreparing}
              title={`Share the ${reportName} picture`}
            >
              <ButtonIcon name="share" size={13} color="#0d9488" />
              <span>Share</span>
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
