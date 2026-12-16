import { expect, it } from "vitest";
import { changeDeliverySession, deliveryPushBody } from "./deliveryNotificationEvent";

it.each(["Delivered", "Pending"])("uses a stop number for %s alerts", (status) => {
  const stop = { customer_name: "Private Name", address: "Private Road", orderId: "a",
    status: status === "Pending" ? "Delivered" : "Pending" };
  const trip = { status: "active", stops: [stop] };
  const { event, patch } = changeDeliverySession(trip, "rider-status", { orderId: "a", status });
  expect(event.body).toContain("Stop 1");
  expect(event.body).not.toContain("Private");
  expect(deliveryPushBody(event.type)).not.toContain("Private");
  expect(patch.stops[0].customer_name).toBe(stop.customer_name);
});

it("uses fixed lock-screen text even for unfamiliar event types", () => {
  expect(deliveryPushBody("Private Name")).toBe("Delivery details changed. Open the trip to review.");
  expect(deliveryPushBody("closed")).toContain("closed");
});
