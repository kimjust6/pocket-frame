const CACHE_NAME = 'pocket-frame-image-cache-v1';
const META_CACHE_NAME = 'pocket-frame-image-meta-v1';
const SETTINGS_CACHE_NAME = 'pocket-frame-settings-cache';
const DEFAULT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 1 week
const MAX_CACHE_ENTRIES = 500;
const PRUNE_INTERVAL_WRITES = 20;

let imageCachePromise = null;
let metaCachePromise = null;
let writesSincePrune = 0;

function getImageCaches() {
    if (!imageCachePromise) {
        imageCachePromise = caches.open(CACHE_NAME).catch((err) => {
            imageCachePromise = null;
            throw err;
        });
    }
    if (!metaCachePromise) {
        metaCachePromise = caches.open(META_CACHE_NAME).catch((err) => {
            metaCachePromise = null;
            throw err;
        });
    }
    return Promise.all([imageCachePromise, metaCachePromise]);
}

// We want to cache images (local and external), excluding video/audio streams
const IMAGE_URL_PATTERNS = [
    /\/api\/files\//,       // PocketBase files
    /\/api\/assets\//,      // Immich assets
    /\.(png|jpe?g|gif|svg|webp|ico|tiff|bmp)$/i // Generic images
];

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    const allowedCaches = new Set([CACHE_NAME, META_CACHE_NAME, SETTINGS_CACHE_NAME]);
    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => !allowedCaches.has(key))
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

let settingsCacheTtl = null;

async function getCacheTtlMs() {
    if (settingsCacheTtl !== null) return settingsCacheTtl;
    try {
        const settingsCache = await caches.open('pocket-frame-settings-cache');
        const settingsResponse = await settingsCache.match('/settings.json');
        if (settingsResponse) {
            const settings = await settingsResponse.json();
            const ttlSec =
                typeof settings.cache_ttl === 'number' && settings.cache_ttl > 0
                    ? settings.cache_ttl
                    : 604800;
            settingsCacheTtl = ttlSec * 1000;
            return settingsCacheTtl;
        }
    } catch {
        // Fall back to default TTL
    }
    return DEFAULT_CACHE_TTL_MS;
}

function isCacheableResponse(response) {
    return response && (response.status === 200 || response.status === 0);
}

async function getCachedTimestamp(metaCache, request, cachedResponse) {
    const metaRes = await metaCache.match(request);
    if (metaRes) {
        const ts = Number(await metaRes.text());
        if (!Number.isNaN(ts) && ts > 0) return ts;
    }
    const dateHeader = cachedResponse.headers.get('date');
    if (dateHeader) {
        const ts = new Date(dateHeader).getTime();
        if (!Number.isNaN(ts) && ts > 0) return ts;
    }
    return null;
}

async function storeWithTimestamp(cache, metaCache, request, response) {
    try {
        await Promise.all([
            cache.put(request, response.clone()),
            metaCache.put(request, new Response(String(Date.now()))),
        ])
    } catch {
        // Ignore QuotaExceededError or transient Cache API write failures
        return
    }

    // Bound cache size to avoid exhausting storage on smart displays/tablets
    writesSincePrune++;
    if (writesSincePrune >= PRUNE_INTERVAL_WRITES) {
        writesSincePrune = 0;
        try {
            const keys = await cache.keys();
            if (keys.length > MAX_CACHE_ENTRIES) {
                const excess = keys.slice(0, keys.length - MAX_CACHE_ENTRIES);
                await Promise.all(
                    excess.flatMap((k) => [cache.delete(k), metaCache.delete(k)])
                );
            }
        } catch {
            // Best-effort pruning
        }
    }
}

async function handleImageRequest(request) {
    const [cache, metaCache] = await getImageCaches();
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
        const ttl = await getCacheTtlMs();
        const cachedAt = await getCachedTimestamp(metaCache, request, cachedResponse);
        if (cachedAt && ttl) {
            const age = Date.now() - cachedAt;
            if (age > ttl) {
                try {
                    const networkResponse = await fetch(request);
                    if (isCacheableResponse(networkResponse)) {
                        await storeWithTimestamp(cache, metaCache, request, networkResponse);
                        return networkResponse;
                    }
                } catch {
                    // Fall back to stale cached version when offline
                }
            }
        }
        return cachedResponse;
    }

    try {
        const networkResponse = await fetch(request);
        if (isCacheableResponse(networkResponse)) {
            await storeWithTimestamp(cache, metaCache, request, networkResponse);
        }
        return networkResponse;
    } catch (err) {
        console.error('Fetch failed in service worker for:', request.url, err);
        throw err;
    }
}

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'UPDATE_SETTINGS_CACHE_TTL') {
        const ttl = event.data.cache_ttl;
        if (typeof ttl === 'number' && !Number.isNaN(ttl) && ttl > 0) {
            settingsCacheTtl = ttl * 1000;
        } else {
            settingsCacheTtl = null;
        }
    } else if (event.data && event.data.type === 'CLEAR_USER_CACHES') {
        settingsCacheTtl = null;
        imageCachePromise = null;
        metaCachePromise = null;
        writesSincePrune = 0;
        event.waitUntil(
            Promise.all([
                caches.delete(CACHE_NAME),
                caches.delete(META_CACHE_NAME),
                caches.delete(SETTINGS_CACHE_NAME),
            ]).catch(() => {})
        );
    }
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.mode === 'navigate') {
        settingsCacheTtl = null;
    }

    if (request.method !== 'GET') return;

    // Never intercept video/audio streams or byte-range requests (Cache API does not support 206 Partial Content)
    if (
        request.destination === 'video' ||
        request.destination === 'audio' ||
        request.headers.has('range') ||
        /\/video\/playback\b/i.test(url.pathname)
    ) {
        return;
    }

    const isImageRequest =
        request.destination === 'image' ||
        IMAGE_URL_PATTERNS.some(pattern => pattern.test(url.pathname));

    if (isImageRequest) {
        event.respondWith(handleImageRequest(request));
    }
});
