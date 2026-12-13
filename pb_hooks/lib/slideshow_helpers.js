// Helpers for slideshow and settings API

function getAuthUser(e) {
    if (e.auth) return e.auth;

    // Try Authorization header
    try {
        const authHeader = e.request.header.get("Authorization") || e.request.header.get("authorization");
        if (authHeader) {
            const token = authHeader.replace(/^Bearer\s+/i, "").trim();
            if (token) {
                const user = $app.findAuthRecordByToken(token);
                if (user) return user;
            }
        }
    } catch (err) {}

    // Try pb_auth cookie
    try {
        const cookie = e.request.cookie("pb_auth");
        if (cookie && cookie.value) {
            let val = cookie.value;
            try { val = decodeURIComponent(val); } catch (decodeErr) {}
            const parsed = JSON.parse(val);
            if (parsed && parsed.token) {
                const user = $app.findAuthRecordByToken(parsed.token);
                if (user) return user;
            }
        }
    } catch (err) {}

    return null;
}

function getCacheTtlMs(settings) {
    let cacheTtlSec = 7 * 24 * 60 * 60; // 1 week default (604800 seconds)
    const envTtl = $os.getenv("CACHE_TTL_SECONDS");
    if (envTtl) {
        const parsed = parseInt(envTtl, 10);
        if (!isNaN(parsed) && parsed > 0) {
            cacheTtlSec = parsed;
        }
    } else if (settings && typeof settings.cache_ttl !== 'undefined') {
        const parsed = parseInt(settings.cache_ttl, 10);
        if (!isNaN(parsed) && parsed > 0) {
            cacheTtlSec = parsed;
        }
    }
    return cacheTtlSec * 1000;
}

function extractUrlCandidate(rawValue) {
    if (typeof rawValue !== 'string') return '';
    const trimmed = rawValue.trim();
    if (!trimmed) return '';
    const markdown = trimmed.match(/^\[[^\]]+\]\((https?:\/\/[^\s)]+)\)$/i);
    if (markdown && markdown[1]) return markdown[1].trim();
    return trimmed;
}

function isBlockedMetadataHost(hostname) {
    if (!hostname) return true;
    let host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
    // Handle IPv4-mapped IPv6 addresses (e.g., ::ffff:169.254.169.254 or 0:0:0:0:0:ffff:...)
    host = host.replace(/^(?:0+:){5}ffff:/, '::ffff:');
    if (host.startsWith('::ffff:')) {
        host = host.slice(7);
    }
    // Block cloud instance metadata endpoints while allowing self-hosted LAN/local Immich servers
    if (host === 'metadata.google.internal') return true;
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
        const a = parseInt(ipv4[1], 10);
        const b = parseInt(ipv4[2], 10);
        if (a === 169 && b === 254) return true;
    }
    // Hex-encoded IPv4-mapped IPv6 (e.g., a9fe:a9fe -> 169.254.169.254)
    if (/^a9fe:[0-9a-f]{1,4}$/.test(host)) {
        return true;
    }
    // Integer or hex IPv4 in 169.254.0.0/16
    if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
        const ipInt = host.startsWith('0x') ? parseInt(host, 16) : parseInt(host, 10);
        if (!isNaN(ipInt) && ((ipInt >>> 16) & 0xffff) === 0xa9fe) return true;
    }
    if (/^fe80:/i.test(host)) {
        return true;
    }
    return false;
}

function normalizeHttpUrl(rawValue) {
    const candidate = extractUrlCandidate(rawValue);
    if (!candidate) return '';
    const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(candidate)
        ? candidate
        : `https://${candidate}`;
    const match = withScheme.match(/^https?:\/\/([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(:\d+)?(\/.*)?$/);
    if (!match) return '';
    if (isBlockedMetadataHost(match[1])) return '';
    return withScheme;
}

function parseIntWithDefault(value, fallback, minValue) {
    if (value === null || value === undefined || value === '') return fallback;
    const parsed = parseInt(value, 10);
    if (isNaN(parsed)) return fallback;
    if (typeof minValue === 'number' && parsed < minValue) return fallback;
    return parsed;
}

function getDefaultSettings() {
    return {
        id: 'defaultsettings',
        color_primary: "#d9d9d9",
        color_accent: "#50fbc2",
        color_background: "#282525",
        search_engine: "",
        fallback_url: "",
        fallback_urls: [],
        active_album: "",
        randomize: false,
        prioritize_videos: false,
        latest_pin_count: 6,
        slide_interval: 7,
        video_repeat_threshold: 5,
        video_repeat_count: 3,
        autoplay_fullscreen: false,
        cache_ttl: 604800
    };
}

function getOrCreateUserSettings(userId) {
    const defaults = getDefaultSettings();
    const records = $app.findRecordsByFilter("flame_settings", "user = {:user}", "", 1, 0, { user: userId });
    let record = records && records.length ? records[0] : null;

    if (!record) {
        $app.runInTransaction((txApp) => {
            const existing = txApp.findRecordsByFilter("flame_settings", "user = {:user}", "", 1, 0, { user: userId });
            if (existing && existing.length) {
                record = existing[0];
                return;
            }
            const collection = txApp.findCollectionByNameOrId("flame_settings");
            record = new Record(collection);
            record.set("user", userId);
            record.set("color_primary", defaults.color_primary);
            record.set("color_accent", defaults.color_accent);
            record.set("color_background", defaults.color_background);
            record.set("search_engine", defaults.search_engine);
            record.set("latest_pin_count", defaults.latest_pin_count);
            record.set("slide_interval", defaults.slide_interval);
            record.set("video_repeat_threshold", defaults.video_repeat_threshold);
            record.set("video_repeat_count", defaults.video_repeat_count);
            record.set("cache_ttl", defaults.cache_ttl);
            txApp.save(record);
        });
    }

    const rawSearchEngine = record.getString("search_engine");
    const settings = {
        id: record.id,
        user: record.getString("user") || userId,
        color_primary: record.getString("color_primary") || defaults.color_primary,
        color_accent: record.getString("color_accent") || defaults.color_accent,
        color_background: record.getString("color_background") || defaults.color_background,
        search_engine: rawSearchEngine === "https://www.google.com/search?q=" ? "" : (rawSearchEngine || defaults.search_engine),
        fallback_url: record.getString("fallback_url") || defaults.fallback_url,
        fallback_urls: [],
        active_album: record.getString("active_album") || "",
        randomize: record.getBool("randomize"),
        prioritize_videos: record.getBool("prioritize_videos"),
        latest_pin_count: parseIntWithDefault(record.getInt("latest_pin_count"), 6, 0),
        slide_interval: parseIntWithDefault(record.getInt("slide_interval"), 7, 1),
        video_repeat_threshold: parseIntWithDefault(record.getInt("video_repeat_threshold"), 5, 0),
        video_repeat_count: parseIntWithDefault(record.getInt("video_repeat_count"), 3, 1),
        autoplay_fullscreen: record.getBool("autoplay_fullscreen"),
        cache_ttl: parseIntWithDefault(record.getInt("cache_ttl"), 604800, 1)
    };

    return { record, settings };
}

function writeCacheEntry(cacheKey, payload, expiresAt) {
    $app.store().set("flame_cache_" + cacheKey, JSON.stringify(payload));
    let keysList = [];
    try {
        const rawKeys = $app.store().get("flame_cache_keys");
        if (rawKeys) keysList = JSON.parse(rawKeys);
    } catch (kErr) {}

    let foundIndex = -1;
    for (let idx = 0; idx < keysList.length; idx++) {
        const item = keysList[idx];
        if ((typeof item === 'string' && item === cacheKey) || (item && item.key === cacheKey)) {
            foundIndex = idx;
            break;
        }
    }
    const newEntry = { key: cacheKey, expiresAt };
    if (foundIndex > -1) {
        keysList[foundIndex] = newEntry;
    } else {
        keysList.push(newEntry);
    }
    $app.store().set("flame_cache_keys", JSON.stringify(keysList));
}

function parseShareInfo(urlValue) {
    const normalized = normalizeHttpUrl(urlValue);
    if (!normalized) return null;
    const match = normalized.match(/^(https?:\/\/[^\/]+)\/share\/([^\/\?]+)(?:\?.*)?$/);
    if (!match) return null;
    const origin = match[1];
    const shareKey = match[2];
    let atToken = '';
    const atMatch = normalized.match(/[?&]at=([^&]+)/);
    if (atMatch) {
        atToken = decodeURIComponent(atMatch[1]);
    }
    return { origin, shareKey, atToken };
}

function parseDurationSeconds(rawDuration) {
    if (typeof rawDuration === 'number' && !isNaN(rawDuration)) {
        return Math.max(0, Math.round(rawDuration));
    }
    if (typeof rawDuration === 'string' && rawDuration.includes(':')) {
        const parts = rawDuration.split(':').map(Number);
        if (parts.length === 3 && parts.every(n => !isNaN(n))) {
            return Math.max(0, Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]));
        }
    }
    return 0;
}

function collectAssetIds(value, bucket) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) {
            collectAssetIds(value[i], bucket);
        }
        return;
    }
    if (typeof value.id === 'string') {
        const type = typeof value.type === 'string' ? value.type.toUpperCase() : '';
        if (!type || type === 'IMAGE' || type === 'VIDEO') {
            bucket.push({
                id: value.id,
                type: type === 'VIDEO' ? 'VIDEO' : 'IMAGE',
                duration: parseDurationSeconds(value.duration)
            });
            return;
        }
    }
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
        collectAssetIds(value[keys[i]], bucket);
    }
}

function fetchSharePayload(origin, shareKey, atToken, log) {
    const encodedKey = encodeURIComponent(shareKey);
    const atQuery = atToken ? `&at=${encodeURIComponent(atToken)}` : '';
    const urls = [
        `${origin}/api/shared-links/me?key=${encodedKey}${atQuery}`,
        `${origin}/api/shared-links/${encodedKey}${atToken ? `?at=${encodeURIComponent(atToken)}` : ''}`
    ];
    for (const url of urls) {
        try {
            log("fetchSharePayload trying url: " + url);
            const res = $http.send({
                url,
                method: "GET",
                headers: { "accept": "application/json" },
                timeout: 10
            });
            if (res.statusCode === 200 && res.json) {
                return res.json;
            }
        } catch (err) {
            log("fetchSharePayload url: " + url + " error: " + err.message);
        }
    }

    const urlsWithHeaders = [
        `${origin}/api/shared-links/me`,
        `${origin}/api/shared-links`
    ];
    for (const url of urlsWithHeaders) {
        try {
            log("fetchSharePayload trying header url: " + url);
            const res = $http.send({
                url,
                method: "GET",
                headers: {
                    "accept": "application/json",
                    "x-share-key": shareKey
                },
                timeout: 10
            });
            if (res.statusCode === 200 && res.json) {
                return res.json;
            }
        } catch (err) {
            log("fetchSharePayload header url: " + url + " error: " + err.message);
        }
    }
    return null;
}

function fetchOgImageFallback(urlValue, log) {
    try {
        const safeUrl = normalizeHttpUrl(urlValue);
        if (!safeUrl) return [];
        log("fetchOgImageFallback trying: " + safeUrl);
        const res = $http.send({
            url: safeUrl,
            method: "GET",
            timeout: 10
        });
        if (res.statusCode === 200 && res.raw) {
            const html = res.raw;
            const match =
                html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
                html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
            if (match && match[1]) {
                return [match[1].replace(/&amp;/g, '&')];
            }
        }
    } catch (err) {
        log("fetchOgImageFallback error: " + err.message);
    }
    return [];
}

function parseAmazonShare(urlValue) {
    const normalized = normalizeHttpUrl(urlValue);
    if (!normalized) return null;
    const match = normalized.match(/^(https?:\/\/[^\/]+)\/photos\/share\/([^\/\?]+)/);
    if (!match) return null;
    return {
        origin: match[1],
        shareId: match[2]
    };
}

function fetchAmazonPhotos(origin, shareId, log) {
    const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    const baseHeaders = {
        "accept": "application/json",
        "user-agent": userAgent
    };

    try {
        log("fetchAmazonPhotos: warming session by visiting share page...");
        const sharePageUrl = `${origin}/photos/share/${shareId}?sort=sortOldestToNewest`;
        const sharePageRes = $http.send({
            url: sharePageUrl,
            method: "GET",
            headers: { "user-agent": userAgent, "accept": "text/html" },
            timeout: 10
        });

        let cookieHeader = "";
        if (sharePageRes.cookies && sharePageRes.cookies.length > 0) {
            const firstCookie = sharePageRes.cookies[0];
            if (firstCookie.name) {
                cookieHeader = sharePageRes.cookies.map(c => `${c.name}=${c.value}`).join("; ");
            } else if (firstCookie.Name) {
                cookieHeader = sharePageRes.cookies.map(c => `${c.Name}=${c.Value}`).join("; ");
            }
        }

        if (!cookieHeader) {
            const setCookie = sharePageRes.headers && (
                sharePageRes.headers["set-cookie"] ||
                sharePageRes.headers["Set-Cookie"]
            );
            if (setCookie) {
                const rawHeaders = Array.isArray(setCookie) ? setCookie : [setCookie];
                cookieHeader = rawHeaders.map(h => h.split(";")[0].trim()).join("; ");
            }
        }

        const headers = Object.assign({}, baseHeaders);
        if (cookieHeader) {
            headers["cookie"] = cookieHeader;
        }

        const shareUrl = `${origin}/drive/v1/shares/${shareId}?shareId=${shareId}&resourceVersion=V2&ContentType=JSON`;
        const shareRes = $http.send({
            url: shareUrl,
            method: "GET",
            headers,
            timeout: 10
        });
        if (shareRes.statusCode !== 200 || !shareRes.json) {
            return null;
        }

        const nodeInfoId = shareRes.json.nodeInfo && shareRes.json.nodeInfo.id;
        if (!nodeInfoId) return null;

        const folderUrl = `${origin}/drive/v1/nodes/${nodeInfoId}/children?asset=ALL&limit=1&searchOnFamily=false&shareId=${shareId}&offset=0&resourceVersion=V2&ContentType=JSON`;
        const folderRes = $http.send({
            url: folderUrl,
            method: "GET",
            headers,
            timeout: 10
        });
        if (folderRes.statusCode !== 200 || !folderRes.json || !folderRes.json.data || !folderRes.json.data.length) {
            return null;
        }

        const folderId = folderRes.json.data[0].id;
        const images = [];
        let offset = 0;
        const limit = 200;
        let hasMore = true;

        while (hasMore && images.length < 5000) {
            const itemsUrl = `${origin}/drive/v1/nodes/${folderId}/children?asset=ALL&limit=${limit}&searchOnFamily=false&shareId=${shareId}&offset=${offset}&resourceVersion=V2&ContentType=JSON&tempLink=true`;
            const itemsRes = $http.send({
                url: itemsUrl,
                method: "GET",
                headers,
                timeout: 15
            });
            if (itemsRes.statusCode !== 200 || !itemsRes.json || !itemsRes.json.data) {
                break;
            }

            const nodes = itemsRes.json.data;
            if (nodes.length === 0) break;

            for (const node of nodes) {
                if (node.status === "AVAILABLE" && node.tempLink) {
                    const isVideo = node.contentProperties && node.contentProperties.contentType && node.contentProperties.contentType.startsWith("video/");
                    const type = isVideo ? "VIDEO" : "IMAGE";
                    const presignedLink = node.tempLink.replace("/cdproxy/templink/", "/v2/download/presigned/");
                    const separator = presignedLink.includes("?") ? "&" : "?";
                    const url = `${presignedLink}${separator}shareId=${shareId}`;
                    images.push({ url, type, duration: 0 });
                }
            }

            if (nodes.length < limit) {
                hasMore = false;
            } else {
                offset += limit;
            }
        }

        return {
            images,
            albumName: (shareRes.json.nodeInfo && shareRes.json.nodeInfo.name) || "Amazon Photos Shared Album"
        };
    } catch (e) {
        log("fetchAmazonPhotos exception: " + e.message);
    }
    return null;
}

function fetchGooglePhotos(urlValue, log) {
    try {
        const safeUrl = normalizeHttpUrl(urlValue);
        if (!safeUrl) return null;
        log("fetchGooglePhotos: fetching URL: " + safeUrl);
        const res = $http.send({
            url: safeUrl,
            method: "GET",
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            },
            timeout: 15
        });
        if (res.statusCode !== 200 || !res.raw) return null;

        const html = res.raw;
        let albumName = "Google Photos Album";
        const titleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
                           html.match(/<title>([^<]+)<\/title>/i);
        if (titleMatch && titleMatch[1]) {
            albumName = titleMatch[1]
                .replace(/&#39;/g, "'")
                .replace(/&quot;/g, '"')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>');
        }

        const pattern = /"https:\/\/lh3\.googleusercontent\.com\/pw\/([^"=]+)"/g;
        const ids = new Set();
        let match;
        while ((match = pattern.exec(html)) !== null) {
            const id = match[1].replace(/\\/g, "");
            ids.add(id);
        }

        const images = [];
        for (const id of ids) {
            images.push({
                url: `https://lh3.googleusercontent.com/pw/${id}=w2048-h2048`,
                type: "IMAGE",
                duration: 0
            });
        }

        return { images, albumName };
    } catch (e) {
        log("fetchGooglePhotos exception: " + e.message);
    }
    return null;
}

function biasedShuffle(array) {
    const len = array.length;
    if (len <= 1) return;
    const itemsWithScore = array.map((item, index) => {
        const score = Math.random() + (1 - index / len) * 0.5;
        return { item, score };
    });
    itemsWithScore.sort((a, b) => b.score - a.score);
    for (let i = 0; i < len; i++) {
        array[i] = itemsWithScore[i].item;
    }
}

function findOwnedRecord(collectionName, recordId, userId) {
    if (!recordId) return null;
    try {
        const record = $app.findRecordById(collectionName, recordId);
        if (record && record.getString("user") === userId) {
            return record;
        }
    } catch (err) {}
    return null;
}

function parseFallbackUrls(rawValue, legacyAmazonUrl) {
    let fallbackUrls = [];
    if (Array.isArray(rawValue)) {
        fallbackUrls = rawValue;
    } else if (typeof rawValue === 'string' && rawValue.trim()) {
        try {
            const parsed = JSON.parse(rawValue);
            fallbackUrls = Array.isArray(parsed) ? parsed : [rawValue];
        } catch (err) {
            fallbackUrls = [rawValue];
        }
    }
    fallbackUrls = fallbackUrls
        .filter(u => typeof u === 'string' && u.trim())
        .map(u => u.trim());
    if (fallbackUrls.length === 0 && legacyAmazonUrl) {
        fallbackUrls = [legacyAmazonUrl];
    }
    return fallbackUrls;
}

function isValidHexColor(value) {
    return typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim());
}

function evictExpiredCache() {
    const nowTime = Date.now();
    let lastEviction = 0;
    try {
        lastEviction = parseInt($app.store().get("flame_cache_last_eviction") || "0", 10);
    } catch (err) {}

    if (nowTime - lastEviction <= 300000) return;

    let cacheKeys = [];
    try {
        const rawKeys = $app.store().get("flame_cache_keys");
        if (rawKeys) cacheKeys = JSON.parse(rawKeys);
    } catch (err) {}

    const nextCacheKeys = [];
    let cacheKeysChanged = false;
    for (let i = 0; i < cacheKeys.length; i++) {
        const entry = cacheKeys[i];
        if (!entry) {
            cacheKeysChanged = true;
            continue;
        }
        let key = "";
        let expiresAt = 0;
        if (typeof entry === 'object' && entry !== null && entry.key) {
            key = entry.key;
            expiresAt = entry.expiresAt || 0;
        } else if (typeof entry === 'string') {
            key = entry;
            try {
                const rawCache = $app.store().get("flame_cache_" + key);
                if (rawCache) {
                    const cached = JSON.parse(rawCache);
                    expiresAt = cached.expiresAt || 0;
                }
            } catch (err) {}
            cacheKeysChanged = true;
        }
        if (!key) {
            cacheKeysChanged = true;
            continue;
        }
        if (expiresAt < nowTime) {
            $app.store().remove("flame_cache_" + key);
            cacheKeysChanged = true;
        } else {
            nextCacheKeys.push({ key, expiresAt });
        }
    }
    if (cacheKeysChanged) {
        $app.store().set("flame_cache_keys", JSON.stringify(nextCacheKeys));
    }
    try {
        $app.store().set("flame_cache_last_eviction", nowTime.toString());
    } catch (err) {}
}

function resolveActiveAlbum(userId, record, settings) {
    if (!record) return;
    let activeAlbum = findOwnedRecord("flame_albums", settings.active_album, userId);

    if (!activeAlbum) {
        try {
            const albums = $app.findRecordsByFilter("flame_albums", "user = {:user}", "order,created", 1, 0, { user: userId });
            if (albums && albums.length > 0) {
                activeAlbum = albums[0];
                record.set("active_album", activeAlbum.id);
                $app.save(record);
            }
        } catch (err) {}
    }

    if (activeAlbum) {
        settings.search_engine = activeAlbum.getString("immich_url") || "";
        settings.fallback_url = activeAlbum.getString("amazon_url") || "";
        settings.fallback_urls = parseFallbackUrls(activeAlbum.getString("fallback_urls"), settings.fallback_url);
        settings.albumName = activeAlbum.getString("name") || "";
        settings.active_album = activeAlbum.id;
    }
}

function fetchImmichAssets(shareUrl, settings, log) {
    const info = parseShareInfo(shareUrl);
    if (!info) return null;

    const cacheKey = info.shareKey;
    let cached = null;
    try {
        const rawCache = $app.store().get("flame_cache_" + cacheKey);
        if (rawCache) cached = JSON.parse(rawCache);
    } catch (err) {}

    const now = Date.now();
    const cacheTtlMs = getCacheTtlMs(settings);

    if (cached && cached.expiresAt > now && cached.assets && cached.assets.length > 0) {
        return {
            assets: cached.assets,
            albumName: cached.albumName || '',
            statusText: `Loaded ${cached.assets.length} items from Immich (cached).`,
            shareInfo: info
        };
    }

    const payload = fetchSharePayload(info.origin, info.shareKey, info.atToken, log);
    let assetIds = [];
    let albumName = '';

    if (payload) {
        if (payload.album && payload.album.albumName) {
            albumName = payload.album.albumName;
        }
        const directAssetIds = [];
        collectAssetIds(payload.assets || [], directAssetIds);
        if (directAssetIds.length > 0) {
            assetIds = directAssetIds;
        } else if (payload.album && payload.album.id) {
            const albumId = payload.album.id;
            const encodedKey = encodeURIComponent(info.shareKey);
            const atQuery = info.atToken ? `&at=${encodeURIComponent(info.atToken)}` : '';
            try {
                const bucketsUrl = `${info.origin}/api/timeline/buckets?key=${encodedKey}&albumId=${albumId}${atQuery}`;
                const bucketsRes = $http.send({
                    url: bucketsUrl,
                    method: "GET",
                    headers: { "accept": "application/json" },
                    timeout: 10
                });
                if (bucketsRes.statusCode === 200 && bucketsRes.json) {
                    const buckets = bucketsRes.json;
                    let totalCount = 0;
                    for (const bucket of buckets) {
                        if (totalCount >= 5000) break;
                        try {
                            const bucketUrl = `${info.origin}/api/timeline/bucket?key=${encodedKey}&albumId=${albumId}&timeBucket=${encodeURIComponent(bucket.timeBucket)}${atQuery}`;
                            const bucketRes = $http.send({
                                url: bucketUrl,
                                method: "GET",
                                headers: { "accept": "application/json" },
                                timeout: 10
                            });
                            if (bucketRes.statusCode === 200 && bucketRes.json && Array.isArray(bucketRes.json.id)) {
                                const ids = bucketRes.json.id;
                                const isImageArray = bucketRes.json.isImage || [];
                                const durationArray = bucketRes.json.duration || [];
                                for (let i = 0; i < ids.length; i++) {
                                    const isImg = isImageArray[i] !== false;
                                    const durMs = Number(durationArray[i]) || 0;
                                    assetIds.push({
                                        id: ids[i],
                                        type: isImg ? 'IMAGE' : 'VIDEO',
                                        duration: durMs ? Math.round(durMs / 1000) : 0
                                    });
                                }
                                totalCount += ids.length;
                            }
                        } catch (bErr) {}
                    }
                }
            } catch (bErr) {}
        }
    }

    if (assetIds.length > 0) {
        const newCache = {
            assets: assetIds,
            albumName,
            expiresAt: now + cacheTtlMs
        };
        try {
            writeCacheEntry(cacheKey, newCache, newCache.expiresAt);
        } catch (sErr) {}
        return {
            assets: assetIds,
            albumName,
            statusText: `Loaded ${assetIds.length} item${assetIds.length === 1 ? '' : 's'} from Immich.`,
            shareInfo: info
        };
    }

    if (cached && cached.assets && cached.assets.length > 0) {
        return {
            assets: cached.assets,
            albumName: cached.albumName || '',
            statusText: `Loaded ${cached.assets.length} items from Immich (stale cache).`,
            shareInfo: info
        };
    }

    return { assets: [], albumName, statusText: '', shareInfo: info };
}

function fetchFallbackAssets(fallbackUrls, settings, log) {
    if (!fallbackUrls || fallbackUrls.length === 0) return null;

    const now = Date.now();
    const cacheTtlMs = getCacheTtlMs(settings);
    let allFallbackAssets = [];
    const successfulAlbums = [];

    for (let i = 0; i < fallbackUrls.length; i++) {
        const url = fallbackUrls[i];
        if (!url) continue;
        const isAmazon = url.includes("amazon.") || url.includes("/photos/share/");
        const isGoogle = url.includes("photos.google.com") || url.includes("photos.app.goo.gl");

        let cacheKey = "";
        let fetcher = null;

        if (isAmazon) {
            const amazonInfo = parseAmazonShare(url);
            if (amazonInfo) {
                cacheKey = "amz_" + amazonInfo.shareId;
                fetcher = () => {
                    const payload = fetchAmazonPhotos(amazonInfo.origin, amazonInfo.shareId, log);
                    if (payload && payload.images && payload.images.length > 0) {
                        return { images: payload.images, albumName: payload.albumName || "Amazon Photos" };
                    }
                    return null;
                };
            }
        } else if (isGoogle) {
            const urlMatch = url.match(/(https?:\/\/[^\s]+)/);
            const cleanUrl = urlMatch ? urlMatch[1] : url;
            cacheKey = "gphoto_" + $security.md5(cleanUrl);
            fetcher = () => fetchGooglePhotos(cleanUrl, log);
        }

        if (!cacheKey || !fetcher) continue;

        let cached = null;
        try {
            const rawCache = $app.store().get("flame_cache_" + cacheKey);
            if (rawCache) cached = JSON.parse(rawCache);
        } catch (e) {}

        const defaultName = isAmazon ? "Amazon Photos" : "Google Photos";
        if (cached && cached.expiresAt > now && cached.images && cached.images.length > 0) {
            allFallbackAssets = allFallbackAssets.concat(cached.images);
            successfulAlbums.push(cached.albumName || defaultName);
        } else {
            const result = fetcher();
            if (result && result.images && result.images.length > 0) {
                allFallbackAssets = allFallbackAssets.concat(result.images);
                successfulAlbums.push(result.albumName || defaultName);
                const newCache = {
                    images: result.images,
                    albumName: result.albumName,
                    expiresAt: now + cacheTtlMs
                };
                try {
                    writeCacheEntry(cacheKey, newCache, newCache.expiresAt);
                } catch (e) {}
            } else if (cached && cached.images && cached.images.length > 0) {
                allFallbackAssets = allFallbackAssets.concat(cached.images);
                successfulAlbums.push(cached.albumName || defaultName);
            }
        }
    }

    if (allFallbackAssets.length === 0) return null;

    const albumName = Array.from(new Set(successfulAlbums)).join(" & ");
    return {
        assets: allFallbackAssets,
        albumName,
        statusText: `Loaded ${allFallbackAssets.length} items from fallback albums (${albumName}).`
    };
}

function arrangeSlides(rawAssets, settings) {
    if (!rawAssets || rawAssets.length === 0) return [];
    const pinCount = settings.latest_pin_count;

    if (rawAssets.length <= pinCount) {
        if (!settings.prioritize_videos) return rawAssets;
        const videos = rawAssets.filter(x => x.type === 'VIDEO');
        const photos = rawAssets.filter(x => x.type !== 'VIDEO');
        return videos.concat(photos);
    }

    const pinned = rawAssets.slice(0, pinCount);
    const rest = rawAssets.slice(pinCount);

    if (settings.prioritize_videos) {
        const restVideos = rest.filter(x => x.type === 'VIDEO');
        const restPhotos = rest.filter(x => x.type !== 'VIDEO');
        if (settings.randomize) {
            biasedShuffle(restVideos);
            biasedShuffle(restPhotos);
        }
        return pinned.concat(restVideos.concat(restPhotos));
    }

    if (settings.randomize) {
        biasedShuffle(rest);
        return pinned.concat(rest);
    }

    return rawAssets;
}

function formatSlideAssets(images, shareInfo) {
    if (!images || images.length === 0) return [];
    const origin = shareInfo ? shareInfo.origin : '';
    const shareKey = shareInfo ? encodeURIComponent(shareInfo.shareKey) : '';
    const atQuery = shareInfo && shareInfo.atToken ? `&at=${encodeURIComponent(shareInfo.atToken)}` : '';

    return images.map(img => {
        if (shareInfo && img.id) {
            const url = img.type === 'VIDEO'
                ? `${origin}/api/assets/${img.id}/video/playback?key=${shareKey}${atQuery}`
                : `${origin}/api/assets/${img.id}/thumbnail?key=${shareKey}&size=preview${atQuery}`;
            return {
                url,
                type: img.type,
                duration: img.duration || 0
            };
        }
        return {
            url: img.url,
            type: img.type || 'IMAGE',
            duration: img.duration || 0
        };
    });
}

module.exports = {
    getAuthUser,
    getCacheTtlMs,
    parseIntWithDefault,
    getDefaultSettings,
    getOrCreateUserSettings,
    writeCacheEntry,
    extractUrlCandidate,
    normalizeHttpUrl,
    parseShareInfo,
    collectAssetIds,
    fetchSharePayload,
    fetchOgImageFallback,
    parseAmazonShare,
    fetchAmazonPhotos,
    fetchGooglePhotos,
    biasedShuffle,
    findOwnedRecord,
    parseFallbackUrls,
    isValidHexColor,
    evictExpiredCache,
    resolveActiveAlbum,
    fetchImmichAssets,
    fetchFallbackAssets,
    arrangeSlides,
    formatSlideAssets
};
