const CACHE_NAME = 'pocket-frame-image-cache-v1';
const DEFAULT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 1 week

// We want to cache images (local and external)
const IMAGE_URL_PATTERNS = [
    /\/api\/files\//,       // PocketBase files
    /\/api\/assets\//,      // Immich assets
    /\.(png|jpe?g|gif|svg|webp|ico|tiff|bmp)$/i // Generic images
];

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

let settingsCacheTtl = null;

async function getCacheTtlMs() {
    if (settingsCacheTtl !== null) return settingsCacheTtl;
    try {
        const settingsCache = await caches.open('pocket-frame-settings-cache');
        const settingsResponse = await settingsCache.match('/settings.json');
        if (settingsResponse) {
            const settings = await settingsResponse.json();
            settingsCacheTtl = (settings.cache_ttl || 604800) * 1000;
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

async function handleImageRequest(request) {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
        const ttl = await getCacheTtlMs();
        const dateHeader = cachedResponse.headers.get('date');
        if (dateHeader && ttl) {
            const age = Date.now() - new Date(dateHeader).getTime();
            if (age > ttl) {
                try {
                    const networkResponse = await fetch(request);
                    if (isCacheableResponse(networkResponse)) {
                        cache.put(request, networkResponse.clone());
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
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    } catch (err) {
        console.error('Fetch failed in service worker for:', request.url, err);
        throw err;
    }
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.mode === 'navigate') {
        settingsCacheTtl = null;
    }

    const isImageRequest =
        request.destination === 'image' ||
        IMAGE_URL_PATTERNS.some(pattern => pattern.test(url.pathname) || pattern.test(url.href));

    if (isImageRequest && request.method === 'GET') {
        event.respondWith(handleImageRequest(request));
    }
});
