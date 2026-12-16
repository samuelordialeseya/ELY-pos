import { useState, useRef, useCallback, useEffect } from "react";

// One notification at a time. An error outranks a warning, which outranks a
// success, so a quick "Cart cleared" can never wipe out "Save failed" before
// the cashier reads it. A lower-priority message waits until the current one ends.
export const TOAST_TONES = {
  success: { rank: 1, ms: 2200 },
  warning: { rank: 2, ms: 3500 },
  error: { rank: 3, ms: 6000 }
};

export function normalizeTone(tone) {
  return TOAST_TONES[tone] ? tone : "success";
}

// Returns "show" to replace the current toast now, or "queue" to show it next.
export function toastAction(current, incomingTone) {
  if (!current) return "show";
  return TOAST_TONES[normalizeTone(incomingTone)].rank >= TOAST_TONES[current.tone].rank
    ? "show"
    : "queue";
}

/**
 * Timer-safe toast notification hook.
 * showToast(message, tone) where tone is "success" (default), "warning" or "error".
 */
export function useToast() {
  const [toast, setToast] = useState(null);
  const currentRef = useRef(null);
  const queuedRef = useRef(null);
  const timerRef = useRef(null);
  const idRef = useRef(0);

  const present = useCallback((first) => {
    function run(next) {
      if (timerRef.current) clearTimeout(timerRef.current);
      currentRef.current = next;
      setToast(next);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        const queued = queuedRef.current;
        queuedRef.current = null;
        if (queued) {
          run(queued);
        } else {
          currentRef.current = null;
          setToast(null);
        }
      }, TOAST_TONES[next.tone].ms);
    }
    run(first);
  }, []);

  const showToast = useCallback((msg, tone) => {
    if (!msg) return;
    const next = { id: ++idRef.current, message: String(msg), tone: normalizeTone(tone) };
    if (toastAction(currentRef.current, next.tone) === "show") {
      present(next);
    } else {
      queuedRef.current = next;
    }
  }, [present]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return { toast, showToast };
}
