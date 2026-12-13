// Auth resolution and user-scoped settings/album repository helpers

const validation = require(__hooks + '/lib/validation.js')

function getAuthUser(e) {
    if (e.auth) return e.auth

    // Try Authorization header
    try {
        const authHeader =
            e.request.header.get('Authorization') ||
            e.request.header.get('authorization')
        if (authHeader) {
            const token = authHeader.replace(/^Bearer\s+/i, '').trim()
            if (token) {
                const user = $app.findAuthRecordByToken(token)
                if (user) return user
            }
        }
    } catch (err) {}

    // Try pb_auth cookie
    try {
        const cookie = e.request.cookie('pb_auth')
        if (cookie && cookie.value) {
            let val = cookie.value
            try {
                val = decodeURIComponent(val)
            } catch (decodeErr) {}
            const parsed = JSON.parse(val)
            if (parsed && parsed.token) {
                const user = $app.findAuthRecordByToken(parsed.token)
                if (user) return user
            }
        }
    } catch (err) {}

    return null
}

function getDefaultSettings() {
    return {
        id: 'defaultsettings',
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
    }
}

function getOrCreateUserSettings(userId) {
    const defaults = getDefaultSettings()
    const records = $app.findRecordsByFilter(
        'flame_settings',
        'user = {:user}',
        '',
        1,
        0,
        { user: userId }
    )
    let record = records && records.length ? records[0] : null

    if (!record) {
        $app.runInTransaction((txApp) => {
            const existing = txApp.findRecordsByFilter(
                'flame_settings',
                'user = {:user}',
                '',
                1,
                0,
                { user: userId }
            )
            if (existing && existing.length) {
                record = existing[0]
                return
            }
            const collection = txApp.findCollectionByNameOrId('flame_settings')
            record = new Record(collection)
            record.set('user', userId)
            record.set('color_primary', defaults.color_primary)
            record.set('color_accent', defaults.color_accent)
            record.set('color_background', defaults.color_background)
            record.set('search_engine', defaults.search_engine)
            record.set('latest_pin_count', defaults.latest_pin_count)
            record.set('slide_interval', defaults.slide_interval)
            record.set(
                'video_repeat_threshold',
                defaults.video_repeat_threshold
            )
            record.set('video_repeat_count', defaults.video_repeat_count)
            record.set('cache_ttl', defaults.cache_ttl)
            txApp.save(record)
        })
    }

    const rawSearchEngine = record.getString('search_engine')
    const settings = {
        id: record.id,
        user: record.getString('user') || userId,
        color_primary:
            record.getString('color_primary') || defaults.color_primary,
        color_accent: record.getString('color_accent') || defaults.color_accent,
        color_background:
            record.getString('color_background') || defaults.color_background,
        search_engine:
            rawSearchEngine === 'https://www.google.com/search?q='
                ? ''
                : rawSearchEngine || defaults.search_engine,
        fallback_url: record.getString('fallback_url') || defaults.fallback_url,
        fallback_urls: [],
        active_album: record.getString('active_album') || '',
        randomize: record.getBool('randomize'),
        prioritize_videos: record.getBool('prioritize_videos'),
        latest_pin_count: validation.parseIntWithDefault(
            record.getInt('latest_pin_count'),
            6,
            0
        ),
        slide_interval: validation.parseIntWithDefault(
            record.getInt('slide_interval'),
            7,
            1
        ),
        video_repeat_threshold: validation.parseIntWithDefault(
            record.getInt('video_repeat_threshold'),
            5,
            0
        ),
        video_repeat_count: validation.parseIntWithDefault(
            record.getInt('video_repeat_count'),
            3,
            1
        ),
        autoplay_fullscreen: record.getBool('autoplay_fullscreen'),
        cache_ttl: validation.parseIntWithDefault(
            record.getInt('cache_ttl'),
            604800,
            1
        ),
    }

    return { record, settings }
}

function findOwnedRecord(collectionName, recordId, userId) {
    if (!recordId) return null
    try {
        const record = $app.findRecordById(collectionName, recordId)
        if (record && record.getString('user') === userId) {
            return record
        }
    } catch (err) {}
    return null
}

function resolveActiveAlbum(userId, record, settings) {
    if (!record) return
    let activeAlbum = findOwnedRecord(
        'flame_albums',
        settings.active_album,
        userId
    )

    if (!activeAlbum) {
        try {
            const albums = $app.findRecordsByFilter(
                'flame_albums',
                'user = {:user}',
                'order,created',
                1,
                0,
                { user: userId }
            )
            if (albums && albums.length > 0) {
                activeAlbum = albums[0]
                record.set('active_album', activeAlbum.id)
                $app.save(record)
            }
        } catch (err) {}
    }

    if (activeAlbum) {
        settings.search_engine = activeAlbum.getString('immich_url') || ''
        settings.fallback_url = activeAlbum.getString('amazon_url') || ''
        settings.fallback_urls = validation.parseFallbackUrls(
            activeAlbum.getString('fallback_urls'),
            settings.fallback_url
        )
        settings.albumName = activeAlbum.getString('name') || ''
        settings.active_album = activeAlbum.id
    }
}

module.exports = {
    getAuthUser,
    getDefaultSettings,
    getOrCreateUserSettings,
    findOwnedRecord,
    resolveActiveAlbum,
}
