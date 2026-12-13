// Fallback album fetchers (Amazon Photos & Google Photos)

const validation = require(__hooks + '/lib/validation.js')
const cache = require(__hooks + '/lib/cache.js')
const http = require(__hooks + '/lib/http.js')

const MAX_AMAZON_ASSETS = 5000

function parseAmazonShare(urlValue) {
    const normalized = validation.normalizeHttpUrl(urlValue)
    if (!normalized) return null
    const match = normalized.match(
        /^(https?:\/\/[^\/]+)\/photos\/share\/([^\/\?]+)/
    )
    if (!match) return null
    return {
        origin: match[1],
        shareId: match[2],
    }
}

function extractCookieHeader(sharePageRes) {
    if (sharePageRes.cookies && sharePageRes.cookies.length > 0) {
        const firstCookie = sharePageRes.cookies[0]
        if (firstCookie.name) {
            return sharePageRes.cookies
                .map((c) => `${c.name}=${c.value}`)
                .join('; ')
        }
        if (firstCookie.Name) {
            return sharePageRes.cookies
                .map((c) => `${c.Name}=${c.Value}`)
                .join('; ')
        }
    }

    const setCookie =
        sharePageRes.headers &&
        (sharePageRes.headers['set-cookie'] ||
            sharePageRes.headers['Set-Cookie'])
    if (setCookie) {
        const rawHeaders = Array.isArray(setCookie) ? setCookie : [setCookie]
        return rawHeaders.map((h) => h.split(';')[0].trim()).join('; ')
    }
    return ''
}

function fetchAmazonPhotos(origin, shareId, log = () => {}) {
    const baseHeaders = {
        accept: 'application/json',
        'user-agent': validation.BROWSER_USER_AGENT,
    }

    try {
        log('fetchAmazonPhotos: warming session by visiting share page...')
        const sharePageUrl = `${origin}/photos/share/${shareId}?sort=sortOldestToNewest`
        const sharePageRes = $http.send({
            url: sharePageUrl,
            method: 'GET',
            headers: {
                'user-agent': validation.BROWSER_USER_AGENT,
                accept: 'text/html',
            },
            timeout: 10,
        })

        const cookieHeader = extractCookieHeader(sharePageRes)
        const headers = Object.assign({}, baseHeaders)
        if (cookieHeader) {
            headers['cookie'] = cookieHeader
        }

        const shareUrl = `${origin}/drive/v1/shares/${shareId}?shareId=${shareId}&resourceVersion=V2&ContentType=JSON`
        const shareJson = http.fetchJson(shareUrl, headers, 10)
        if (!shareJson) return null

        const nodeInfoId = shareJson.nodeInfo && shareJson.nodeInfo.id
        if (!nodeInfoId) return null

        const folderUrl = `${origin}/drive/v1/nodes/${nodeInfoId}/children?asset=ALL&limit=1&searchOnFamily=false&shareId=${shareId}&offset=0&resourceVersion=V2&ContentType=JSON`
        const folderJson = http.fetchJson(folderUrl, headers, 10)
        if (!folderJson || !folderJson.data || !folderJson.data.length) {
            return null
        }

        const folderId = folderJson.data[0].id
        const images = []
        let offset = 0
        const limit = 200
        let hasMore = true

        while (hasMore && images.length < MAX_AMAZON_ASSETS) {
            const itemsUrl = `${origin}/drive/v1/nodes/${folderId}/children?asset=ALL&limit=${limit}&searchOnFamily=false&shareId=${shareId}&offset=${offset}&resourceVersion=V2&ContentType=JSON&tempLink=true`
            const itemsJson = http.fetchJson(itemsUrl, headers, 15)
            if (!itemsJson || !itemsJson.data) {
                break
            }

            const nodes = itemsJson.data
            if (nodes.length === 0) break

            for (const node of nodes) {
                if (node.status === 'AVAILABLE' && node.tempLink) {
                    const isVideo =
                        node.contentProperties &&
                        node.contentProperties.contentType &&
                        node.contentProperties.contentType.startsWith('video/')
                    const type = isVideo ? 'VIDEO' : 'IMAGE'
                    const presignedLink = node.tempLink.replace(
                        '/cdproxy/templink/',
                        '/v2/download/presigned/'
                    )
                    const separator = presignedLink.includes('?') ? '&' : '?'
                    const url = `${presignedLink}${separator}shareId=${shareId}`
                    images.push({ url, type, duration: 0 })
                }
            }

            if (nodes.length < limit) {
                hasMore = false
            } else {
                offset += limit
            }
        }

        return {
            images,
            albumName:
                (shareJson.nodeInfo && shareJson.nodeInfo.name) ||
                'Amazon Photos Shared Album',
        }
    } catch (e) {
        log('fetchAmazonPhotos exception: ' + e.message)
    }
    return null
}

function fetchGooglePhotos(urlValue, log = () => {}) {
    try {
        const safeUrl = validation.normalizeHttpUrl(urlValue)
        if (!safeUrl) return null
        log('fetchGooglePhotos: fetching URL: ' + safeUrl)
        const res = $http.send({
            url: safeUrl,
            method: 'GET',
            headers: { 'User-Agent': validation.BROWSER_USER_AGENT },
            timeout: 15,
        })
        if (res.statusCode !== 200 || !res.raw) return null

        const html = res.raw
        let albumName = validation.extractMetaContent(html, 'og:title')
        if (!albumName) {
            const titleMatch = html.match(/<title>([^<]+)<\/title>/i)
            albumName =
                titleMatch && titleMatch[1]
                    ? validation.decodeHtmlEntities(titleMatch[1])
                    : 'Google Photos Album'
        }

        const pattern = /"https:\/\/lh3\.googleusercontent\.com\/pw\/([^"=]+)"/g
        const ids = new Set()
        let match
        while ((match = pattern.exec(html)) !== null) {
            ids.add(match[1].replace(/\\/g, ''))
        }

        const images = []
        for (const id of ids) {
            images.push({
                url: `https://lh3.googleusercontent.com/pw/${id}=w2048-h2048`,
                type: 'IMAGE',
                duration: 0,
            })
        }

        return { images, albumName }
    } catch (e) {
        log('fetchGooglePhotos exception: ' + e.message)
    }
    return null
}

function fetchFallbackAssets(fallbackUrls, settings, log = () => {}) {
    if (!fallbackUrls || fallbackUrls.length === 0) return null

    const now = Date.now()
    const cacheTtlMs = cache.getCacheTtlMs(settings)
    let allFallbackAssets = []
    const successfulAlbums = []

    for (let i = 0; i < fallbackUrls.length; i++) {
        const url = fallbackUrls[i]
        if (!url) continue
        const isAmazon =
            url.includes('amazon.') || url.includes('/photos/share/')
        const isGoogle =
            url.includes('photos.google.com') ||
            url.includes('photos.app.goo.gl')

        let cacheKey = ''
        let fetcher = null

        if (isAmazon) {
            const amazonInfo = parseAmazonShare(url)
            if (amazonInfo) {
                cacheKey = 'amz_' + amazonInfo.shareId
                fetcher = () => {
                    const payload = fetchAmazonPhotos(
                        amazonInfo.origin,
                        amazonInfo.shareId,
                        log
                    )
                    if (
                        payload &&
                        payload.images &&
                        payload.images.length > 0
                    ) {
                        return {
                            images: payload.images,
                            albumName: payload.albumName || 'Amazon Photos',
                        }
                    }
                    return null
                }
            }
        } else if (isGoogle) {
            const urlMatch = url.match(/(https?:\/\/[^\s]+)/)
            const cleanUrl = urlMatch ? urlMatch[1] : url
            cacheKey = 'gphoto_' + $security.md5(cleanUrl)
            fetcher = () => fetchGooglePhotos(cleanUrl, log)
        }

        if (!cacheKey || !fetcher) continue

        const cached = cache.readCacheEntry(cacheKey)
        const defaultName = isAmazon ? 'Amazon Photos' : 'Google Photos'
        if (
            cached &&
            cached.expiresAt > now &&
            cached.images &&
            cached.images.length > 0
        ) {
            allFallbackAssets = allFallbackAssets.concat(cached.images)
            successfulAlbums.push(cached.albumName || defaultName)
        } else {
            const result = fetcher()
            if (result && result.images && result.images.length > 0) {
                allFallbackAssets = allFallbackAssets.concat(result.images)
                successfulAlbums.push(result.albumName || defaultName)
                const newCache = {
                    images: result.images,
                    albumName: result.albumName,
                    expiresAt: now + cacheTtlMs,
                }
                try {
                    cache.writeCacheEntry(
                        cacheKey,
                        newCache,
                        newCache.expiresAt
                    )
                } catch (e) {}
            } else if (cached && cached.images && cached.images.length > 0) {
                allFallbackAssets = allFallbackAssets.concat(cached.images)
                successfulAlbums.push(cached.albumName || defaultName)
            }
        }
    }

    if (allFallbackAssets.length === 0) return null

    const albumName = Array.from(new Set(successfulAlbums)).join(' & ')
    return {
        assets: allFallbackAssets,
        albumName,
        statusText: `Loaded ${allFallbackAssets.length} items from fallback albums (${albumName}).`,
    }
}

module.exports = {
    parseAmazonShare,
    fetchAmazonPhotos,
    fetchGooglePhotos,
    fetchFallbackAssets,
}
