// Papelito's service worker: shows pushes and opens what they are about. Nothing is cached.

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data;
  try {
    data = event.data.json();
  } catch {
    return;
  }
  const shown = self.registration.showNotification(data.title, {
    body: data.body || undefined,
    icon: "/icons/icon-192.png",
    // A newer push about the same todo replaces the one still showing.
    tag: data.tag,
    renotify: true,
    data: { url: data.url || "/" },
  });
  const badge = "setAppBadge" in self.navigator
    ? (data.unread > 0 ? self.navigator.setAppBadge(data.unread) : self.navigator.clearAppBadge()).catch(() => {})
    : Promise.resolve();
  event.waitUntil(Promise.all([shown, badge]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      // Show it in a Papelito window that is already open, instead of opening another.
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        return open.navigate(url).catch(() => self.clients.openWindow(url));
      }
      return self.clients.openWindow(url);
    }),
  );
});
