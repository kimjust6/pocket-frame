// Shared validation, URL normalization, and HTML parsing utilities for PocketBase hooks

const BROWSER_USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

function parseIntWithDefault(value, fallback, minValue, maxValue) {
    if (value === null || value === undefined || value === '') return fallback
    const parsed = parseInt(value, 10)
    if (isNaN(parsed)) return fallback
    if (typeof minValue === 'number' && parsed < minValue) return fallback
    if (typeof maxValue === 'number' && parsed > maxValue) return maxValue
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

function parseIpv4Octet(part) {
    if (/^0x[0-9a-f]+$/i.test(part)) return parseInt(part, 16)
    if (/^0[0-7]+$/.test(part)) return parseInt(part, 8)
    if (/^\d+$/.test(part)) return parseInt(part, 10)
    return NaN
}

function expandIpv6Hextets(host) {
    // Handle optional embedded IPv4 suffix (e.g. ::ffff:169.254.169.254)
    let work = host
    const lastColon = work.lastIndexOf(':')
    if (lastColon !== -1 && work.slice(lastColon + 1).includes('.')) {
        const ipv4Parts = work.slice(lastColon + 1).split('.')
        if (ipv4Parts.length !== 4) return null
        const octets = ipv4Parts.map(parseIpv4Octet)
        if (octets.some((o) => isNaN(o) || o < 0 || o > 255)) return null
        const hi = ((octets[0] << 8) | octets[1]).toString(16)
        const lo = ((octets[2] << 8) | octets[3]).toString(16)
        work = work.slice(0, lastColon + 1) + hi + ':' + lo
    }

    const doubleColonParts = work.split('::')
    if (doubleColonParts.length > 2) return null

    const left = doubleColonParts[0]
        ? doubleColonParts[0].split(':').filter(Boolean)
        : []
    const right =
        doubleColonParts.length === 2 && doubleColonParts[1]
            ? doubleColonParts[1].split(':').filter(Boolean)
            : []

    const missing = 8 - (left.length + right.length)
    if (doubleColonParts.length === 1 && missing !== 0) return null
    if (missing < 0) return null

    const full = left
        .concat(Array(missing).fill('0'))
        .concat(right)
        .map((h) => parseInt(h, 16))
    if (
        full.length !== 8 ||
        full.some((n) => isNaN(n) || n < 0 || n > 0xffff)
    ) {
        return null
    }
    return full
}

function isBlockedIpv4Tuple(octets) {
    if (!octets || octets.length !== 4) return false
    // 169.254.0.0/16 (link-local / cloud metadata), 127.0.0.0/8 (loopback), 0.0.0.0/8
    if (octets[0] === 169 && octets[1] === 254) return true
    if (octets[0] === 127 || octets[0] === 0) return true
    // 100.100.100.200 (Alibaba Cloud metadata), 168.63.129.16 (Azure WireServer)
    if (
        (octets[0] === 100 &&
            octets[1] === 100 &&
            octets[2] === 100 &&
            octets[3] === 200) ||
        (octets[0] === 168 &&
            octets[1] === 63 &&
            octets[2] === 129 &&
            octets[3] === 16)
    ) {
        return true
    }
    return false
}

function parseShorthandIpv4(parts) {
    if (parts.length < 2 || parts.length > 4) return null
    const nums = parts.map(parseIpv4Octet)
    if (nums.some((n) => isNaN(n) || n < 0)) return null
    if (parts.length === 4) {
        return nums.every((n) => n <= 255) ? nums : null
    }
    if (parts.length === 3) {
        if (nums[0] > 255 || nums[1] > 255 || nums[2] > 0xffff) return null
        return [nums[0], nums[1], (nums[2] >>> 8) & 0xff, nums[2] & 0xff]
    }
    if (nums[0] > 255 || nums[1] > 0xffffff) return null
    return [
        nums[0],
        (nums[1] >>> 16) & 0xff,
        (nums[1] >>> 8) & 0xff,
        nums[1] & 0xff,
    ]
}

function isBlockedMetadataHost(hostname) {
    if (!hostname) return true
    let host = hostname
        .toLowerCase()
        .replace(/^\[|\]$/g, '')
        .replace(/\.+$/, '')
    if (!host) return true

    // Block cloud instance metadata endpoints and loopback/unspecified hosts while allowing self-hosted LAN Immich servers
    if (
        host === 'metadata.google.internal' ||
        host === 'metadata' ||
        host === 'localhost' ||
        host.endsWith('.localhost')
    ) {
        return true
    }

    if (host.includes(':')) {
        const hextets = expandIpv6Hextets(host)
        if (!hextets) return true
        // Unspecified (::) or Loopback (::1)
        const isAllZeroPrefix = hextets.slice(0, 7).every((h) => h === 0)
        if (isAllZeroPrefix && (hextets[7] === 0 || hextets[7] === 1)) {
            return true
        }
        // Link-local fe80::/10
        if ((hextets[0] & 0xffc0) === 0xfe80) return true
        // AWS IPv6 IMDS (fd00:ec2::254)
        if (
            hextets[0] === 0xfd00 &&
            hextets[1] === 0x0ec2 &&
            hextets[2] === 0 &&
            hextets[3] === 0 &&
            hextets[4] === 0 &&
            hextets[5] === 0 &&
            hextets[6] === 0 &&
            hextets[7] === 0x0254
        ) {
            return true
        }
        // IPv4-mapped (::ffff:x.x.x.x) or IPv4-compatible (::x.x.x.x)
        const isZeroPrefix = hextets.slice(0, 5).every((h) => h === 0)
        if (isZeroPrefix && (hextets[5] === 0xffff || hextets[5] === 0)) {
            const embeddedOctets = [
                (hextets[6] >>> 8) & 0xff,
                hextets[6] & 0xff,
                (hextets[7] >>> 8) & 0xff,
                hextets[7] & 0xff,
            ]
            if (isBlockedIpv4Tuple(embeddedOctets)) {
                return true
            }
        }
        // Fallback: direct a9fe:xxxx prefix
        if (hextets[0] === 0xa9fe) return true
        return false
    }

    const ipv4 = host.split('.')
    if (ipv4.length >= 2 && ipv4.length <= 4) {
        const octets = parseShorthandIpv4(ipv4)
        if (octets && isBlockedIpv4Tuple(octets)) {
            return true
        }
    }

    // Integer, hex, or octal IPv4 in blocked ranges
    if (/^(?:0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(host)) {
        const ipInt = host.startsWith('0x')
            ? parseInt(host, 16)
            : host.startsWith('0') && host.length > 1
              ? parseInt(host, 8)
              : parseInt(host, 10)
        if (!isNaN(ipInt)) {
            const octets = [
                (ipInt >>> 24) & 0xff,
                (ipInt >>> 16) & 0xff,
                (ipInt >>> 8) & 0xff,
                ipInt & 0xff,
            ]
            if (isBlockedIpv4Tuple(octets)) {
                return true
            }
        }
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
        /^https?:\/\/([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(:\d+)?([\/?].*)?$/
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
    const trimmedLegacy =
        typeof legacyAmazonUrl === 'string' ? legacyAmazonUrl.trim() : ''
    if (fallbackUrls.length === 0 && trimmedLegacy) {
        fallbackUrls = [trimmedLegacy]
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

const AMAZON_HOST_PATTERN =
    /(^|\.)amazon\.(com|co\.uk|de|fr|it|es|ca|co\.jp|com\.au|in|nl|se|pl|com\.br|com\.mx|sg|ae|sa|eg|tr|be)$/i

function isAmazonHost(hostname) {
    return typeof hostname === 'string' && AMAZON_HOST_PATTERN.test(hostname)
}

module.exports = {
    BROWSER_USER_AGENT,
    parseIntWithDefault,
    isValidHexColor,
    extractUrlCandidate,
    isBlockedMetadataHost,
    isAmazonHost,
    normalizeHttpUrl,
    parseFallbackUrls,
    parseDurationSeconds,
    decodeHtmlEntities,
    extractMetaContent,
}
