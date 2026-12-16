import { useLayoutEffect, useRef } from "react";

const controls = "button, input, select, textarea, a[href], [tabindex]";

// Bind to the dialog itself so a nested keypad can own Tab independently.
export default function useDialogFocus(open, initialSelector) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    const initial = initialSelector && dialog.querySelector(initialSelector);
    (initial || dialog).focus({ preventScroll: true });

    function cycle(event) {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const items = [...dialog.querySelectorAll(controls)].filter(el =>
        el.tabIndex >= 0 && !el.matches(":disabled") && !el.closest("[inert]") &&
        el.getClientRects().length && getComputedStyle(el).visibility !== "hidden"
      );
      const first = items[0];
      const last = items.at(-1);
      if (!first || (event.shiftKey ? event.target === first || event.target === dialog : event.target === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    dialog.addEventListener("keydown", cycle);
    return () => {
      dialog.removeEventListener("keydown", cycle);
      if (previous?.isConnected && !dialog.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, initialSelector]);
  return ref;
}
