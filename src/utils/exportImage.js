/**
 * Detects whether the current runtime is iOS / iPadOS (including iPadOS 13+ requesting desktop site).
 */
function isIOSDevice() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
    (Boolean(window.navigator?.userAgent?.includes("Macintosh")) &&
      "ontouchend" in document)
  );
}

/**
 * Saves a canvas as a PNG with a plain download link, on every device.
 *
 * This is the flow the store iPad (iPad Air 2, home-screen app) has always handled well:
 * Safari downloads the picture and shows it in its Downloads list (top right), where the
 * cashier taps Share. Do not add an iPad-only path that calls navigator.share or opens /
 * navigates to the image after the picture is made: by then Safari no longer counts the
 * tap, the share and new-tab attempts are blocked, and navigating replaces the whole
 * home-screen app with the image (no back button), which looks like a freeze.
 */
export async function exportCanvasImage(canvas, filename, onSuccess, onError) {
  if (!canvas) {
    if (onError) onError("Canvas element not found");
    return;
  }

  try {
    const link = document.createElement("a");
    link.download = filename;
    link.href = canvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (onSuccess) onSuccess("Saved successfully");
  } catch (e) {
    console.error("Download error:", e);
    if (onError) onError("Download failed: " + e.message);
  }
}

/**
 * Renders a DOM element to a canvas with html2canvas (loaded on demand).
 * Uses adaptive resolution scaling (1.5x on iPad/iOS to protect 2GB RAM on iPad Air 2, 2x on desktop).
 * The caller must release the canvas (width = height = 0) when done.
 */
async function renderElementToCanvas(elementId, hideSelector) {
  const element = document.getElementById(elementId);
  if (!element) throw new Error("Target element not found");

  const hiddenEl = hideSelector ? element.querySelector(hideSelector) : null;
  const prevDisplay = hiddenEl ? hiddenEl.style.display : "";
  if (hiddenEl) hiddenEl.style.display = "none";

  try {
    const { default: html2canvas } = await import("html2canvas");
    const captureScale = isIOSDevice() ? 1.5 : 2;
    return await html2canvas(element, {
      scale: captureScale,
      backgroundColor: "#ffffff",
      logging: false,
      useCORS: true,
      // html2canvas copies the whole page before drawing. Every tab stays mounted, so that is
      // ~1,900 elements and froze the iPad Air 2 for ~20s. Copy only the target, the elements
      // that contain it, and <head> (styles); skip everything else.
      ignoreElements: (node) =>
        !(node === element || node.contains(element) || element.contains(node) || node.closest?.("head")),
      scrollY: 0,
      scrollX: 0,
      windowWidth: element.scrollWidth,
      windowHeight: element.scrollHeight,
      onclone: (clonedDoc) => {
        const clonedEl = clonedDoc.getElementById(elementId);
        if (clonedEl) {
          clonedEl.style.boxShadow = "none";
          clonedEl.style.margin = "0";
          clonedEl.style.height = "auto";
          clonedEl.style.maxHeight = "none";
          clonedEl.style.overflow = "visible";
          if (clonedEl.classList.contains("receipt-thermal-paper")) {
            clonedEl.style.width = "390px";
            clonedEl.style.maxWidth = "390px";
          }
        }
      }
    });
  } finally {
    if (hiddenEl) hiddenEl.style.display = prevDisplay || "flex";
  }
}

function releaseCanvas(canvas) {
  // Explicitly release WebKit canvas backing store memory on 2GB RAM iPads
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Dynamically imports html2canvas on demand and exports a DOM element by ID to PNG.
 * Immediately frees WebKit canvas memory after export.
 */
export async function captureElementToPng(
  elementId,
  filename,
  { hideSelector, onSuccess, onError } = {}
) {
  let canvas = null;
  try {
    canvas = await renderElementToCanvas(elementId, hideSelector);
    await exportCanvasImage(canvas, filename, onSuccess, onError);
  } catch (err) {
    console.error("Capture error:", err);
    if (onError) onError(err.message || "Capture failed");
  } finally {
    releaseCanvas(canvas);
  }
}
