// Shows Foxwood notifications. It does not store or change any page, so the website always loads fresh.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const safePath = (link) => (typeof link === "string" && /^\/(?![/\\])/.test(link) ? link : "/dashboard/account");

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { /* show the default text */ }
  event.waitUntil((async () => {
    await self.registration.showNotification(d.title || "Foxwood Properties", {
      body: d.body || "", icon: "/app-192.png?v=10", badge: "/badge-96.png",
      tag: d.tag || undefined, renotify: !!d.tag, data: { link: safePath(d.link) },
    });
    if (typeof d.unread === "number" && self.navigator.setAppBadge) await self.navigator.setAppBadge(d.unread).catch(() => {});
    const open = await self.clients.matchAll({ type: "window" });
    open.forEach((c) => c.postMessage({ type: "fw-notification" }));
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(safePath(event.notification.data && event.notification.data.link), self.location.origin).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window" });
    const win = open.find((c) => c.focused) || open[0];
    if (win) {
      try { await win.focus(); await win.navigate(url); return; } catch { /* open a new window instead */ }
    }
    await self.clients.openWindow(url);
  })());
});
