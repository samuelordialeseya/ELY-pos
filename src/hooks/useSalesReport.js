import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useStore } from "../context/StoreContext";
import { useCart } from "../context/CartContext";
import { getLocalDateKey } from "../utils/dateUtils";
import { computeDailyClosing, readPastClosing } from "../services/statsService";

// Both entry points take one snapshot for the screen, print and sharing.
export function useSalesReport(showToast) {
  const { user, isOwnerAccount, isDemoMode } = useAuth();
  const { activeOrders, syncStatus } = useStore();
  const { registerWrites } = useCart();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);

  async function openDay(day) {
    if (!day || loading) return;
    setLoading(true);
    try {
      const report = isDemoMode || day === getLocalDateKey()
        ? computeDailyClosing(activeOrders, day)
        : await readPastClosing(user, isOwnerAccount, day);
      const provisional = !isDemoMode && (report.provisional || syncStatus.state !== "synced" || registerWrites.length > 0);
      setSummary({ ...report, provisional });
    } catch {
      showToast("Could not load that day’s sales. Check your connection and try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  return { summary, setSummary, loading, openDay };
}
