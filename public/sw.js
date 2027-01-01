const CACHE_NAME = "golf-nuts-v1";
const STATIC_ASSETS = ["/", "/dashboard", "/golf_nuts_badge.jpg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/golf_nuts_badge.jpg",
      badge: "/golf_nuts_badge.jpg",
      data: { tournamentId: data.tournamentId, url: data.url },
      // Only invitations get Accept / Decline; other notifications (e.g. a new poll) just open the event
      actions:
        data.kind === "invite" || !data.kind
          ? [
              { action: "accept", title: "Accept" },
              { action: "decline", title: "Decline" },
            ]
          : [],
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { tournamentId, url: path } = event.notification.data || {};
  // Event notifications open the event; others (e.g. a new suggestion) say which page to open
  const url = tournamentId ? `/tournaments/${tournamentId}` : path;
  if (!url) return;

  if (tournamentId && (event.action === "accept" || event.action === "decline")) {
    const status = event.action === "accept" ? "ACCEPTED" : "DECLINED";
    event.waitUntil(
      fetch(`/api/tournaments/${tournamentId}/invitations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
        credentials: "include",
      })
    );
  } else {
    event.waitUntil(
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            if ("focus" in client) {
              client.navigate(url);
              return client.focus();
            }
          }
          return self.clients.openWindow(url);
        })
    );
  }
});

self.addEventListener("fetch", (event) => {
  // Only cache GET requests
  if (event.request.method !== "GET") return;

  // Skip API routes — always fetch live
  if (event.request.url.includes("/api/")) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const cloned = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
