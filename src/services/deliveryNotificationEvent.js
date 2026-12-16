const fieldLabels = {
  customer_name: "customer name",
  address: "address",
  delivery_notes: "delivery notes",
  status: "status"
};

export function changeDeliverySession(session, action, payload, now = Date.now()) {
  if (session.status !== "active" || (session.expires_at_ms && session.expires_at_ms <= now)) {
    throw new Error("This delivery trip is closed or expired.");
  }

  const event = { date: session.date, createdAt: now };
  if (action === "close") {
    return {
      patch: { status: "completed" },
      event: { ...event, type: "closed", body: "The store closed this trip" }
    };
  }

  const index = session.stops.findIndex((stop) => stop.orderId === payload.orderId);
  if (index === -1) return null;
  const previous = session.stops[index];
  const next = { ...previous };
  if (action === "details") {
    for (const field of ["customer_name", "address", "delivery_notes"]) {
      if (typeof payload[field] === "string") next[field] = payload[field];
    }
  } else {
    next.status = payload.status;
    if (next.status !== previous.status) {
      next.delivered_at = next.status === "Delivered" ? new Date(now).toISOString() : null;
    }
  }
  const fields = Object.keys(fieldLabels).filter((field) => next[field] !== previous[field]);
  if (!fields.length) return null;

  const stops = [...session.stops];
  stops[index] = next;
  const stopLabel = `Stop ${index + 1}`;
  const delivered = stops.filter((stop) => stop.status === "Delivered").length;
  let body = `Stop ${index + 1} updated · ${fields.map((field) => fieldLabels[field]).join(", ")} changed`;
  let type = "edited";
  if (action === "rider-status") {
    if (next.status === "Pending") {
      body = `${stopLabel} marked pending again`;
      type = "pending";
    } else if (delivered === stops.length) {
      const completion = stops.length === 1 ? "Trip complete" : `All ${stops.length} deliveries complete`;
      body = `${stopLabel} delivered · ${completion}`;
      type = "all-delivered";
    } else {
      body = `${stopLabel} delivered · ${delivered} of ${stops.length} complete`;
      type = "delivered";
    }
  }
  return {
    patch: { stops },
    event: { ...event, type, body, orderId: next.orderId, fields }
  };
}

export function deliveryAlertHash(sessionId, orderId, audience) {
  const route = audience === "pos" ? "delivery-progress" : "delivery";
  return `#${route}/${encodeURIComponent(sessionId)}${orderId ? `/${encodeURIComponent(orderId)}` : ""}`;
}

export function deliveryPushBody(type) {
  switch (type) {
    case "closed": return "The store closed this trip.";
    case "all-delivered": return "All deliveries complete.";
    case "pending": return "A stop was marked pending again.";
    case "delivered": return "A stop was marked delivered.";
    default: return "Delivery details changed. Open the trip to review.";
  }
}
