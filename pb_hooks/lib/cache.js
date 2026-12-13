// Cache management backed by PocketBase $app.store()

const CACHE_PREFIX = 'flame_cache_'
const CACHE_KEYS_KEY = 'flame_cache_keys'
const CACHE_LAST_EVICTION_KEY = 'flame_cache_last_eviction'
const EVICTION_INTERVAL_MS = 300000 // 5 minutes
const DEFAULT_CACHE_TTL_SEC = 7 * 24 * 60 * 60 // 1 week (604800 seconds)
const MAX_CACHE_ENTRIES = 200

function getCacheTtlMs(settings) {
    let cacheTtlSec = DEFAULT_CACHE_TTL_SEC
    const envTtl = $os.getenv('CACHE_TTL_SECONDS')
    if (envTtl) {
        const parsed = parseInt(envTtl, 10)
        if (!isNaN(parsed) && parsed > 0) {
            cacheTtlSec = parsed
        }
    } else if (settings && typeof settings.cache_ttl !== 'undefined') {
        const parsed = parseInt(settings.cache_ttl, 10)
        if (!isNaN(parsed) && parsed > 0) {
            cacheTtlSec = parsed
        }
    }
    return cacheTtlSec * 1000
}

function readCacheEntry(cacheKey) {
    try {
        const rawCache = $app.store().get(CACHE_PREFIX + cacheKey)
        if (!rawCache) return null
        const parsed = JSON.parse(rawCache)
        if (parsed && parsed.expiresAt && parsed.expiresAt < Date.now()) {
            $app.store().remove(CACHE_PREFIX + cacheKey)
            return null
        }
        return parsed
    } catch (err) {
        return null
    }
}

function writeCacheEntry(cacheKey, payload, expiresAt) {
    $app.store().set(CACHE_PREFIX + cacheKey, JSON.stringify(payload))
    let keysList = []
    try {
        const rawKeys = $app.store().get(CACHE_KEYS_KEY)
        if (rawKeys) keysList = JSON.parse(rawKeys)
    } catch (kErr) {}

    let foundIndex = -1
    for (let idx = 0; idx < keysList.length; idx++) {
        const item = keysList[idx]
        if (
            (typeof item === 'string' && item === cacheKey) ||
            (item && item.key === cacheKey)
        ) {
            foundIndex = idx
            break
        }
    }
    const newEntry = { key: cacheKey, expiresAt }
    if (foundIndex > -1) {
        keysList[foundIndex] = newEntry
    } else {
        keysList.push(newEntry)
    }

    // Enforce bounded cache size to prevent unbounded $app.store() growth
    if (keysList.length > MAX_CACHE_ENTRIES) {
        const overflow = keysList.length - MAX_CACHE_ENTRIES
        const removed = keysList.splice(0, overflow)
        for (let i = 0; i < removed.length; i++) {
            const remKey =
                typeof removed[i] === 'string'
                    ? removed[i]
                    : removed[i] && removed[i].key
                      ? removed[i].key
                      : ''
            if (remKey && remKey !== cacheKey) {
                try {
                    $app.store().remove(CACHE_PREFIX + remKey)
                } catch (err) {}
            }
        }
    }

    $app.store().set(CACHE_KEYS_KEY, JSON.stringify(keysList))
}

function evictExpiredCache() {
    const nowTime = Date.now()
    let lastEviction = 0
    try {
        lastEviction = parseInt(
            $app.store().get(CACHE_LAST_EVICTION_KEY) || '0',
            10
        )
    } catch (err) {}

    if (nowTime - lastEviction <= EVICTION_INTERVAL_MS) return

    let cacheKeys = []
    try {
        const rawKeys = $app.store().get(CACHE_KEYS_KEY)
        if (rawKeys) cacheKeys = JSON.parse(rawKeys)
    } catch (err) {}

    const nextCacheKeys = []
    let cacheKeysChanged = false
    for (let i = 0; i < cacheKeys.length; i++) {
        const entry = cacheKeys[i]
        if (!entry) {
            cacheKeysChanged = true
            continue
        }
        let key = ''
        let expiresAt = 0
        if (typeof entry === 'object' && entry !== null && entry.key) {
            key = entry.key
            expiresAt = entry.expiresAt || 0
        } else if (typeof entry === 'string') {
            key = entry
            const cached = readCacheEntry(key)
            if (cached) {
                expiresAt = cached.expiresAt || 0
            }
            cacheKeysChanged = true
        }
        if (!key) {
            cacheKeysChanged = true
            continue
        }
        if (expiresAt < nowTime) {
            $app.store().remove(CACHE_PREFIX + key)
            cacheKeysChanged = true
        } else {
            nextCacheKeys.push({ key, expiresAt })
        }
    }
    if (cacheKeysChanged) {
        // Re-read to avoid dropping keys added concurrently during eviction
        const nextKeySet = new Set(nextCacheKeys.map((n) => n.key))
        const expiredSet = new Set()
        for (let i = 0; i < cacheKeys.length; i++) {
            const entry = cacheKeys[i]
            const k =
                typeof entry === 'string'
                    ? entry
                    : entry && entry.key
                      ? entry.key
                      : ''
            if (k && !nextKeySet.has(k)) {
                expiredSet.add(k)
            }
        }
        let latestKeys = nextCacheKeys
        try {
            const latestRaw = $app.store().get(CACHE_KEYS_KEY)
            if (latestRaw) {
                const parsedLatest = JSON.parse(latestRaw)
                const merged = [...nextCacheKeys]
                const mergedKeySet = new Set(nextKeySet)
                for (let i = 0; i < parsedLatest.length; i++) {
                    const entry = parsedLatest[i]
                    const k =
                        typeof entry === 'string'
                            ? entry
                            : entry && entry.key
                              ? entry.key
                              : ''
                    if (k && !expiredSet.has(k) && !mergedKeySet.has(k)) {
                        mergedKeySet.add(k)
                        merged.push(
                            typeof entry === 'object'
                                ? entry
                                : { key: k, expiresAt: nowTime }
                        )
                    }
                }
                latestKeys = merged
            }
        } catch (err) {}
        $app.store().set(CACHE_KEYS_KEY, JSON.stringify(latestKeys))
    }
    try {
        $app.store().set(CACHE_LAST_EVICTION_KEY, nowTime.toString())
    } catch (err) {}
}

module.exports = {
    getCacheTtlMs,
    readCacheEntry,
    writeCacheEntry,
    evictExpiredCache,
}
