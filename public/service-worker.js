"use strict";

const CACHE_NAME = "anthropic-private-chat-v3";
const SHELL_ASSETS = [
    "/offline.html",
    "/manifest.webmanifest",
    "/css/style.css",
    "/js/pwa.js",
    "/assets/app-icon.svg",
    "/assets/app-icon-192.png",
    "/assets/app-icon-512.png",
    "/assets/apple-touch-icon.png"
];
const CACHED_ASSETS = new Set(SHELL_ASSETS);

self.addEventListener("push", (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (_) {}

    event.waitUntil(self.registration.showNotification(data.title || "Chat exclusivo", {
        body: data.body || "Alguém chamou você.",
        icon: "/assets/app-icon-192.png",
        badge: "/assets/app-icon-192.png",
        data: { url: data.url || "/chat" }
    }));
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const url = event.notification.data?.url || "/chat";
    event.waitUntil(
        self.clients.matchAll({ type: "window", includeUncontrolled: true })
            .then((clients) => {
                const existing = clients.find((client) => "focus" in client);
                if (existing) {
                    return existing.navigate(url).then((client) => client.focus());
                }
                return self.clients.openWindow(url);
            })
    );
});

self.addEventListener("install", (event) => {
    event.waitUntil(Promise.all([
        caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)),
        self.skipWaiting()
    ]));
});

self.addEventListener("activate", (event) => {
    event.waitUntil(Promise.all([
        caches.keys().then((cacheNames) => Promise.all(
            cacheNames
                .filter((cacheName) =>
                    cacheName.startsWith("anthropic-private-chat-") &&
                    cacheName !== CACHE_NAME
                )
                .map((cacheName) => caches.delete(cacheName))
        )),
        self.clients.claim()
    ]));
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    const requestUrl = new URL(request.url);

    if (
        request.method !== "GET" ||
        requestUrl.origin !== self.location.origin
    ) {
        return;
    }

    if (
        requestUrl.pathname.startsWith("/api/") ||
        requestUrl.pathname.startsWith("/socket.io/") ||
        requestUrl.pathname.startsWith("/uploads/")
    ) {
        return;
    }

    if (request.mode === "navigate") {
        event.respondWith(
            fetch(request).catch(async () => {
                const offlinePage = await caches.match("/offline.html");
                if (!offlinePage) {
                    throw new Error("A página offline não está disponível.");
                }
                return offlinePage;
            })
        );
        return;
    }

    if (CACHED_ASSETS.has(requestUrl.pathname)) {
        event.respondWith(
            caches.match(request, { ignoreSearch: true }).then((cachedAsset) =>
                cachedAsset || fetch(request)
            )
        );
    }
});
