import { useLayoutEffect, useState } from "react";

export const MODAL_EXIT_MS = 120;

export function useWorkspaceInputMode() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const onPointer = () => { root.dataset.workspaceInput = "pointer"; };
    const onKey = () => { root.dataset.workspaceInput = "keyboard"; };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
      delete root.dataset.workspaceInput;
    };
  }, []);
}

export default function useExitPresence(value, duration = MODAL_EXIT_MS) {
  const [previousValue, setPreviousValue] = useState(value);
  const [retained, setRetained] = useState(value);
  const isOpen = value != null;
  const skipExit = !isOpen && (
    document.documentElement.dataset.workspaceInput === "keyboard" ||
    document.documentElement.dataset.liteMotion === "on" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  if (value !== previousValue) {
    setPreviousValue(value);
    if (isOpen || skipExit) {
      setRetained(value);
    }
  }

  useLayoutEffect(() => {
    if (isOpen || skipExit) return;
    const timeout = window.setTimeout(() => setRetained(null), duration);
    return () => window.clearTimeout(timeout);
  }, [isOpen, skipExit, duration]);

  const visible = value ?? (skipExit ? null : retained);
  return [visible, isOpen ? "open" : "closing"];
}
