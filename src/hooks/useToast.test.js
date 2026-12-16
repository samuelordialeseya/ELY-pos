import { describe, expect, it } from "vitest";
import { normalizeTone, toastAction, TOAST_TONES } from "./useToast";

describe("toastAction", () => {
  it("shows a message straight away when nothing is on screen", () => {
    expect(toastAction(null, "success")).toBe("show");
  });

  it("never lets a success replace an error the cashier has not read", () => {
    expect(toastAction({ tone: "error" }, "success")).toBe("queue");
    expect(toastAction({ tone: "error" }, "warning")).toBe("queue");
    expect(toastAction({ tone: "warning" }, "success")).toBe("queue");
  });

  it("lets equal or more serious messages replace the current one", () => {
    expect(toastAction({ tone: "success" }, "success")).toBe("show");
    expect(toastAction({ tone: "success" }, "error")).toBe("show");
    expect(toastAction({ tone: "error" }, "error")).toBe("show");
  });

  it("treats an unknown or missing tone as success", () => {
    expect(normalizeTone(undefined)).toBe("success");
    expect(normalizeTone("loud")).toBe("success");
  });

  it("keeps errors up long enough to read", () => {
    expect(TOAST_TONES.error.ms).toBeGreaterThanOrEqual(5000);
  });
});
