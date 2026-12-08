/* global clients, registration */
self.addEventListener("push", (event) => {
  let alert;
  try {
    alert = event.data.json();
  } catch {
    return;
  }
  if (!alert?.id || !alert.body || !/^#delivery(?:-progress)?\/[\w-]+(?:\/[\w%.-]+)?$/.test(alert.hash)) return;
  event.waitUntil(registration.showNotification("ELY.pos Delivery", {
    body: alert.body,
    tag: alert.id,
    icon: "/icon-192.png",
    data: { hash: alert.hash }
  }));
});

self.addEventListener("notificationclick", (event) => {
  const hash = event.notification.data?.hash;
  if (!hash) return;
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL(hash, registration.scope).href;
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const [route, tripId] = hash.split("/");
    const target = windows.find((tab) => {
      const current = new URL(tab.url).hash;
      if (route === "#delivery") return current.split("/").slice(0, 2).join("/") === `#delivery/${tripId}`;
      return !/^#\/?delivery\//.test(current);
    });
    if (target) {
      await target.focus();
      await target.navigate(url);
    } else {
      await clients.openWindow(url);
    }
  })());
});
