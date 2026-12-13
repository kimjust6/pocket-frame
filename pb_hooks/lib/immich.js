// Immich shared album fetcher and OpenGraph preview fallback

const validation = require(__hooks + '/lib/validation.js')
const cache = require(__hooks + '/lib/cache.js')
const http = require(__hooks + '/lib/http.js')

const MAX_TIMELINE_ASSETS = 5000
const WORKING_ENDPOINT_BY_ORIGIN = new Map()
const MAX_ORIGIN_ENDPOINT_HINTS = 50

function parseShareInfo(urlValue) {
    const normalized = validation.normalizeHttpUrl(urlValue)
    if (!normalized) return null
    const match = normalized.match(
        /^(https?:\/\/[^\/]+(?:\/[^\/?#]+)*?)\/share\/([^\/?#]+)\/?(?:\?[^#]*)?(?:#.*)?$/
    )
    if (!match) return null
    const origin = match[1]
    const shareKey = match[2]
    let atToken = ''
    const atMatch = normalized.match(/[?&]at=([^&]+)/)
    if (atMatch) {
        try {
            atToken = decodeURIComponent(atMatch[1])
        } catch (err) {
            atToken = atMatch[1]
        }
    }
    return { origin, shareKey, atToken }
}

function collectAssetIds(value, bucket, depth = 0) {
    if (
        depth > 20 ||
        bucket.length >= MAX_TIMELINE_ASSETS ||
        !value ||
        typeof value !== 'object'
    ) {
        return
    }
    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) {
            if (bucket.length >= MAX_TIMELINE_ASSETS) break
            collectAssetIds(value[i], bucket, depth + 1)
        }
        return
    }
    if (typeof value.id === 'string') {
        const type =
            typeof value.type === 'string' ? value.type.toUpperCase() : ''
        if (!type || type === 'IMAGE' || type === 'VIDEO') {
            bucket.push({
                id: value.id,
                type: type === 'VIDEO' ? 'VIDEO' : 'IMAGE',
                duration: validation.parseDurationSeconds(value.duration),
            })
            return
        }
    }
    const keys = Object.keys(value)
    for (let i = 0; i < keys.length; i++) {
        if (bucket.length >= MAX_TIMELINE_ASSETS) break
        collectAssetIds(value[keys[i]], bucket, depth + 1)
    }
}

function fetchSharePayload(origin, shareKey, atToken, log = () => {}) {
    const encodedKey = encodeURIComponent(shareKey)
    const atQuery = atToken ? `&at=${encodeURIComponent(atToken)}` : ''
    const attempts = [
        {
            url: `${origin}/api/shared-links/me?key=${encodedKey}${atQuery}`,
            headers: { accept: 'application/json' },
            timeout: 10,
        },
        {
            url: `${origin}/api/shared-links/${encodedKey}${atToken ? `?at=${encodeURIComponent(atToken)}` : ''}`,
            headers: { accept: 'application/json' },
            timeout: 5,
        },
        {
            url: `${origin}/api/shared-links/me`,
            headers: {
                accept: 'application/json',
                'x-share-key': shareKey,
            },
            timeout: 5,
        },
        {
            url: `${origin}/api/shared-links`,
            headers: {
                accept: 'application/json',
                'x-share-key': shareKey,
            },
            timeout: 5,
        },
    ]

    const hintedIdx = WORKING_ENDPOINT_BY_ORIGIN.get(origin)
    const order =
        typeof hintedIdx === 'number' &&
        hintedIdx > 0 &&
        hintedIdx < attempts.length
            ? [
                  hintedIdx,
                  ...attempts.map((_, i) => i).filter((i) => i !== hintedIdx),
              ]
            : attempts.map((_, i) => i)

    for (const idx of order) {
        const attempt = attempts[idx]
        try {
            log('fetchSharePayload trying url: ' + attempt.url)
            const json = http.fetchJson(
                attempt.url,
                attempt.headers,
                attempt.timeout
            )
            if (json) {
                if (
                    WORKING_ENDPOINT_BY_ORIGIN.size >= MAX_ORIGIN_ENDPOINT_HINTS
                ) {
                    const firstKey = WORKING_ENDPOINT_BY_ORIGIN.keys().next()
                        .value
                    if (firstKey !== undefined) {
                        WORKING_ENDPOINT_BY_ORIGIN.delete(firstKey)
                    }
                }
                WORKING_ENDPOINT_BY_ORIGIN.set(origin, idx)
                return json
            }
        } catch (err) {
            log(
                'fetchSharePayload url: ' +
                    attempt.url +
                    ' error: ' +
                    err.message
            )
        }
    }
    return null
}

function fetchOgImageFallback(urlValue, log = () => {}) {
    try {
        const safeUrl = validation.normalizeHttpUrl(urlValue)
        if (!safeUrl) return []
        log('fetchOgImageFallback trying: ' + safeUrl)
        const res = $http.send({
            url: safeUrl,
            method: 'GET',
            timeout: 10,
        })
        if (res.statusCode === 200 && res.raw) {
            const ogImage = validation.extractMetaContent(res.raw, 'og:image')
            const safeOgImage = validation.normalizeHttpUrl(ogImage)
            if (safeOgImage) {
                return [safeOgImage]
            }
        }
    } catch (err) {
        log('fetchOgImageFallback error: ' + err.message)
    }
    return []
}

function fetchTimelineAssets(info, albumId) {
    const assetIds = []
    const encodedKey = encodeURIComponent(info.shareKey)
    const encodedAlbumId = encodeURIComponent(albumId)
    const atQuery = info.atToken
        ? `&at=${encodeURIComponent(info.atToken)}`
        : ''
    try {
        const bucketsUrl = `${info.origin}/api/timeline/buckets?key=${encodedKey}&albumId=${encodedAlbumId}${atQuery}`
        const buckets = http.fetchJson(
            bucketsUrl,
            { accept: 'application/json' },
            10
        )
        if (Array.isArray(buckets)) {
            let totalCount = 0
            for (const bucket of buckets) {
                if (totalCount >= MAX_TIMELINE_ASSETS) break
                try {
                    const bucketUrl = `${info.origin}/api/timeline/bucket?key=${encodedKey}&albumId=${encodedAlbumId}&timeBucket=${encodeURIComponent(bucket.timeBucket)}${atQuery}`
                    const bucketJson = http.fetchJson(
                        bucketUrl,
                        { accept: 'application/json' },
                        10
                    )
                    if (bucketJson && Array.isArray(bucketJson.id)) {
                        const ids = bucketJson.id
                        const isImageArray = bucketJson.isImage || []
                        const durationArray = bucketJson.duration || []
                        for (let i = 0; i < ids.length; i++) {
                            if (assetIds.length >= MAX_TIMELINE_ASSETS) break
                            const isImg = isImageArray[i] !== false
                            const durMs = Number(durationArray[i]) || 0
                            assetIds.push({
                                id: ids[i],
                                type: isImg ? 'IMAGE' : 'VIDEO',
                                duration: durMs ? Math.round(durMs / 1000) : 0,
                            })
                        }
                        totalCount = assetIds.length
                    }
                } catch (bErr) {}
            }
        }
    } catch (bErr) {}
    return assetIds
}

function fetchImmichAssets(shareUrl, settings, log = () => {}) {
    const info = parseShareInfo(shareUrl)
    if (!info) return null

    const cacheTtlMs = cache.getCacheTtlMs(settings)
    const userScope = (settings && settings.user) || ''
    const cacheKey = $security.md5(
        `${userScope}|${cacheTtlMs}|${info.origin}|${info.shareKey}|${info.atToken || ''}`
    )
    const cached = cache.readCacheEntry(cacheKey)
    const now = Date.now()

    if (
        cached &&
        cached.expiresAt > now &&
        cached.assets &&
        cached.assets.length > 0
    ) {
        return {
            assets: cached.assets,
            albumName: cached.albumName || '',
            statusText: `Loaded ${cached.assets.length} items from Immich (cached).`,
            shareInfo: info,
        }
    }

    const payload = fetchSharePayload(
        info.origin,
        info.shareKey,
        info.atToken,
        log
    )
    let assetIds = []
    let albumName = ''

    if (payload) {
        if (payload.album && payload.album.albumName) {
            albumName = payload.album.albumName
        }
        const directAssetIds = []
        collectAssetIds(payload.assets || [], directAssetIds)
        if (directAssetIds.length > 0) {
            assetIds = directAssetIds
        } else if (payload.album && payload.album.id) {
            assetIds = fetchTimelineAssets(info, payload.album.id)
        }
    }

    if (assetIds.length > 0) {
        const newCache = {
            assets: assetIds,
            albumName,
            expiresAt: now + cacheTtlMs,
        }
        try {
            cache.writeCacheEntry(cacheKey, newCache, newCache.expiresAt)
        } catch (sErr) {}
        return {
            assets: assetIds,
            albumName,
            statusText: `Loaded ${assetIds.length} item${assetIds.length === 1 ? '' : 's'} from Immich.`,
            shareInfo: info,
        }
    }

    if (cached && cached.assets && cached.assets.length > 0) {
        return {
            assets: cached.assets,
            albumName: cached.albumName || '',
            statusText: `Loaded ${cached.assets.length} items from Immich (stale cache).`,
            shareInfo: info,
        }
    }

    return { assets: [], albumName, statusText: '', shareInfo: info }
}

module.exports = {
    parseShareInfo,
    collectAssetIds,
    fetchSharePayload,
    fetchOgImageFallback,
    fetchImmichAssets,
}
