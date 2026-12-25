const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const serviceWorkerPath = path.join(
    __dirname,
    "..",
    "public",
    "service-worker.js"
);
const serviceWorkerSource = fs.readFileSync(serviceWorkerPath, "utf8");

function createServiceWorker(fetchImplementation = async () => {
    throw new Error("Network unavailable");
}) {
    const handlers = {};
    const precachedAssets = [];
    const cache = {
        addAll: async (assets) => {
            precachedAssets.push(...assets);
        },
        match: async () => undefined
    };
    const caches = {
        open: async () => cache,
        keys: async () => [],
        delete: async () => true,
        match: async (asset) => asset === "/offline.html"
            ? { page: "offline" }
            : undefined
    };
    const self = {
        location: { origin: "https://example.test" },
        clients: { claim: async () => {} },
        skipWaiting: () => {},
        addEventListener: (name, handler) => {
            handlers[name] = handler;
        }
    };

    vm.runInNewContext(serviceWorkerSource, {
        self,
        caches,
        fetch: fetchImplementation,
        URL,
        Promise,
        Set,
        Error
    });

    return { handlers, precachedAssets };
}

test("precaches only the offline page and public shell assets", async () => {
    const { handlers, precachedAssets } = createServiceWorker();
    let installPromise;

    handlers.install({
        waitUntil: (promise) => {
            installPromise = promise;
        }
    });
    await installPromise;

    assert.deepEqual(Array.from(precachedAssets), [
        "/offline.html",
        "/manifest.webmanifest",
        "/css/style.css",
        "/js/pwa.js",
        "/assets/app-icon.svg",
        "/assets/app-icon-192.png",
        "/assets/app-icon-512.png",
        "/assets/apple-touch-icon.png"
    ]);
});

test("manifest provides PNG icons for Android and iOS", () => {
    const manifestPath = path.join(
        __dirname,
        "..",
        "public",
        "manifest.webmanifest"
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    assert.ok(manifest.icons.some((icon) =>
        icon.src === "/assets/app-icon-192.png" &&
        icon.sizes === "192x192" &&
        icon.type === "image/png"
    ));
    assert.ok(manifest.icons.some((icon) =>
        icon.src === "/assets/app-icon-512.png" &&
        icon.sizes === "512x512" &&
        icon.type === "image/png"
    ));
});

test("does not intercept API, Socket.IO, or uploaded file requests", () => {
    const { handlers } = createServiceWorker();

    for (const pathname of [
        "/api/rooms/create",
        "/socket.io/",
        "/uploads/private-file"
    ]) {
        let intercepted = false;
        handlers.fetch({
            request: {
                method: "GET",
                mode: "cors",
                url: `https://example.test${pathname}`
            },
            respondWith: () => {
                intercepted = true;
            }
        });
        assert.equal(intercepted, false, `${pathname} should bypass the worker`);
    }
});

test("serves the offline page when an app navigation cannot reach the network", async () => {
    const { handlers } = createServiceWorker();
    let responsePromise;

    handlers.fetch({
        request: {
            method: "GET",
            mode: "navigate",
            url: "https://example.test/chat?room=private"
        },
        respondWith: (promise) => {
            responsePromise = promise;
        }
    });

    assert.deepEqual(await responsePromise, { page: "offline" });
});
