export const DEFAULT_SETTINGS = Object.freeze({
    id: '',
    color_primary: '#d9d9d9',
    color_accent: '#50fbc2',
    color_background: '#282525',
    search_engine: '',
    fallback_url: '',
    fallback_urls: [],
    active_album: '',
    randomize: false,
    prioritize_videos: false,
    latest_pin_count: 6,
    slide_interval: 7,
    video_repeat_threshold: 5,
    video_repeat_count: 3,
    autoplay_fullscreen: false,
    cache_ttl: 604800,
})

export function isValidHexColor(value) {
    return (
        typeof value === 'string' &&
        /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim())
    )
}

export function parseIntWithDefault(value, fallback, minValue, maxValue) {
    if (value === null || value === undefined || value === '') return fallback
    const parsed = parseInt(value, 10)
    if (
        Number.isNaN(parsed) ||
        (typeof minValue === 'number' && parsed < minValue)
    ) {
        return fallback
    }
    if (typeof maxValue === 'number' && parsed > maxValue) {
        return maxValue
    }
    return parsed
}
