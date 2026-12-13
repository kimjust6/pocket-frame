// Shared validation, URL normalization, and HTML parsing utilities for PocketBase hooks

const BROWSER_USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

function parseIntWithDefault(value, fallback, minValue) {
    if (value === null || value === undefined || value === '') return fallback
    const parsed = parseInt(value, 10)
    if (isNaN(parsed)) return fallback
    if (typeof minValue === 'number' && parsed < minValue) return fallback
    return parsed
}

function isValidHexColor(value) {
    return (
        typeof value === 'string' &&
        /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim())
    )
}

function extractUrlCandidate(rawValue) {
    if (typeof rawValue !== 'string') return ''
    const trimmed = rawValue.trim()
    if (!trimmed) return ''
    const markdown = trimmed.match(/^\[[^\]]+\]\((https?:\/\/[^\s)]+)\)$/i)
    if (markdown && markdown[1]) return markdown[1].trim()
    return trimmed
}

function isBlockedMetadataHost(hostname) {
    if (!hostname) return true
    let host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
    // Handle IPv4-mapped IPv6 addresses (e.g., ::ffff:169.254.169.254 or 0:0:0:0:0:ffff:...)
    host = host.replace(/^(?:0+:){5}ffff:/, '::ffff:')
    if (host.startsWith('::ffff:')) {
        host = host.slice(7)
    }
    // Block cloud instance metadata endpoints while allowing self-hosted LAN/local Immich servers
    if (host === 'metadata.google.internal') return true
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
    if (ipv4) {
        const a = parseInt(ipv4[1], 10)
        const b = parseInt(ipv4[2], 10)
        if (a === 169 && b === 254) return true
    }
    // Hex-encoded IPv4-mapped IPv6 (e.g., a9fe:a9fe -> 169.254.169.254)
    if (/^a9fe:[0-9a-f]{1,4}$/.test(host)) {
        return true
    }
    // Integer or hex IPv4 in 169.254.0.0/16
    if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
        const ipInt = host.startsWith('0x')
            ? parseInt(host, 16)
            : parseInt(host, 10)
        if (!isNaN(ipInt) && ((ipInt >>> 16) & 0xffff) === 0xa9fe) return true
    }
    if (/^fe80:/i.test(host)) {
        return true
    }
    return false
}

function normalizeHttpUrl(rawValue) {
    const candidate = extractUrlCandidate(rawValue)
    if (!candidate) return ''
    const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(candidate)
        ? candidate
        : `https://${candidate}`
    const match = withScheme.match(
        /^https?:\/\/([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(:\d+)?(\/.*)?$/
    )
    if (!match) return ''
    if (isBlockedMetadataHost(match[1])) return ''
    return withScheme
}

function parseFallbackUrls(rawValue, legacyAmazonUrl) {
    let fallbackUrls = []
    if (Array.isArray(rawValue)) {
        fallbackUrls = rawValue
    } else if (typeof rawValue === 'string' && rawValue.trim()) {
        try {
            const parsed = JSON.parse(rawValue)
            fallbackUrls = Array.isArray(parsed) ? parsed : [rawValue]
        } catch (err) {
            fallbackUrls = [rawValue]
        }
    }
    fallbackUrls = fallbackUrls
        .filter((u) => typeof u === 'string' && u.trim())
        .map((u) => u.trim())
    if (fallbackUrls.length === 0 && legacyAmazonUrl) {
        fallbackUrls = [legacyAmazonUrl]
    }
    return fallbackUrls
}

function parseDurationSeconds(rawDuration) {
    if (typeof rawDuration === 'number' && !isNaN(rawDuration)) {
        return Math.max(0, Math.round(rawDuration))
    }
    if (typeof rawDuration === 'string' && rawDuration.includes(':')) {
        const parts = rawDuration.split(':').map(Number)
        if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
            return Math.max(
                0,
                Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])
            )
        }
    }
    return 0
}

function decodeHtmlEntities(str) {
    if (typeof str !== 'string') return ''
    return str
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
}

function extractMetaContent(html, propertyName) {
    if (typeof html !== 'string' || !propertyName) return ''
    const escaped = propertyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const propFirst = new RegExp(
        `<meta[^>]+property=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
        'i'
    )
    const contentFirst = new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${escaped}["']`,
        'i'
    )
    const match = html.match(propFirst) || html.match(contentFirst)
    return match && match[1] ? decodeHtmlEntities(match[1]) : ''
}

module.exports = {
    BROWSER_USER_AGENT,
    parseIntWithDefault,
    isValidHexColor,
    extractUrlCandidate,
    isBlockedMetadataHost,
    normalizeHttpUrl,
    parseFallbackUrls,
    parseDurationSeconds,
    decodeHtmlEntities,
    extractMetaContent,
}
