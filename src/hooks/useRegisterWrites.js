import { useCallback, useState } from "react";

// Keep a receipt reference per tab, never a second queue of sales to replay.
export function useRegisterWrites(uid) {
  const prefix = uid ? "elypos_write:" + encodeURIComponent(uid) + ":" : null;
  const [registerWrites, setWrites] = useState(() => {
    if (!prefix) return [];
    try {
      return Object.keys(sessionStorage).filter((key) => key.startsWith(prefix)).map((key) => ({
        ...JSON.parse(sessionStorage.getItem(key)), key, status: "review"
      }));
    } catch { return []; }
  });

  const dismissWrite = useCallback((key) => {
    try { sessionStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
    setWrites((rows) => rows.filter((row) => row.key !== key));
  }, []);

  const trackWrite = useCallback((commit, id, action, total, draft) => {
    const key = prefix + action + ":" + id;
    const row = { key, action, id, total, status: "pending" };
    try { sessionStorage.setItem(key, JSON.stringify(row)); } catch { /* Keep in memory. */ }
    // Customer details stay in memory and never enter the review log.
    setWrites((rows) => [...rows, { ...row, draft }]);
    commit.then(() => dismissWrite(key), () => {
      setWrites((rows) => rows.map((item) => item.key === key ? { ...item, status: "failed" } : item));
    });
  }, [prefix, dismissWrite]);

  return { registerWrites, trackWrite, dismissWrite };
}
