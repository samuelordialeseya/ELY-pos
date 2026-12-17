import { useCallback, useEffect, useRef, useState } from "react";
import { renderElementToPngFile, sharePictureFile } from "../utils/exportImage";

/**
 * Shares a rendered element (receipt, Z-reading) as a picture through the share sheet.
 *
 * The picture is made once shortly after the sheet opens and reused for every tap, so
 * older iPads don't re-render it per button and Safari still counts the tap as fresh
 * when the share sheet opens. `source` is the data the picture shows (order, summary, or a
 * string key); a new source makes a new picture. sharePicture(appName, { text }) can send
 * a message with the picture.
 */
export default function usePictureShare({ elementId, filename, source, showToast }) {
  const cacheRef = useRef(null);
  const [isPreparing, setIsPreparing] = useState(false);

  const getFile = useCallback(() => {
    const cached = cacheRef.current;
    if (cached && cached.source === source && cached.filename === filename) {
      return cached.promise;
    }
    const promise = renderElementToPngFile(elementId, filename);
    const entry = { source, filename, promise };
    cacheRef.current = entry;
    promise.catch(() => {
      if (cacheRef.current === entry) cacheRef.current = null;
    });
    return promise;
  }, [elementId, filename, source]);

  // Make the picture in the background once the sheet has finished opening.
  useEffect(() => {
    if (!source) {
      cacheRef.current = null;
      return undefined;
    }
    const timer = setTimeout(() => {
      getFile().catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [source, getFile]);

  const sharePicture = useCallback(
    async (appName, { text } = {}) => {
      if (isPreparing) return;
      setIsPreparing(true);
      try {
        const file = await getFile();
        if (appName && showToast) showToast(`Choose ${appName} in the share menu`);
        const result = await sharePictureFile(file, { text });
        if (!showToast) return;
        if (result === "needs-tap") {
          showToast("Picture ready. Tap the button again to send it.", "warning");
        } else if (result === "saved") {
          showToast("Picture saved");
        }
      } catch (err) {
        console.error("Picture share failed:", err);
        if (showToast) showToast("Could not make the picture: " + (err?.message || err), "error");
      } finally {
        setIsPreparing(false);
      }
    },
    [getFile, isPreparing, showToast]
  );

  return { sharePicture, isPreparing };
}
