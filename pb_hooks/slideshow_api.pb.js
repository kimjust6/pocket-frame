// Custom API hook for Pocket Frame Slideshow and Settings
// Endpoints:
//   GET  /api/custom/slideshow
//   GET  /api/custom/settings
//   POST /api/custom/settings

routerAdd('GET', '/api/custom/slideshow', (e) => {
    const cache = require(__hooks + '/lib/cache.js')
    const settingsRepo = require(__hooks + '/lib/settings_repo.js')
    const immich = require(__hooks + '/lib/immich.js')
    const fallbackProviders = require(__hooks + '/lib/fallback_providers.js')
    const slides = require(__hooks + '/lib/slides.js')

    const user = settingsRepo.getAuthUser(e)
    if (!user) {
        return e.json(401, { error: 'Authentication required' })
    }

    cache.evictExpiredCache()

    let settings = settingsRepo.getDefaultSettings()
    try {
        const loaded = settingsRepo.getOrCreateUserSettings(user.id)
        settings = loaded.settings
        settingsRepo.resolveActiveAlbum(user.id, loaded.record, settings)
    } catch (err) {
        console.error('[slideshow_api] Error loading settings:', err)
    }

    let rawAssets = []
    let images = []
    let statusText = 'Loading slideshow...'
    let albumName = settings.albumName || ''
    let shareInfo = null
    const shareUrl = settings.search_engine || ''

    const hasFallbacks =
        settings.fallback_urls && settings.fallback_urls.length > 0

    if (shareUrl) {
        try {
            const immichResult = immich.fetchImmichAssets(shareUrl, settings)
            if (immichResult) {
                shareInfo = immichResult.shareInfo
                if (immichResult.albumName) albumName = immichResult.albumName
                if (immichResult.assets.length > 0) {
                    rawAssets = immichResult.assets
                    statusText = immichResult.statusText
                }
            }
        } catch (err) {
            console.error('[slideshow_api] Error fetching Immich assets:', err)
        }
    }

    if (rawAssets.length === 0 && hasFallbacks) {
        try {
            const fallbackResult = fallbackProviders.fetchFallbackAssets(
                settings.fallback_urls,
                settings
            )
            if (fallbackResult) {
                rawAssets = fallbackResult.assets
                albumName = fallbackResult.albumName
                statusText = fallbackResult.statusText
            }
        } catch (err) {
            console.error(
                '[slideshow_api] Error fetching fallback assets:',
                err
            )
        }
    }

    if (rawAssets.length > 0) {
        images = slides.arrangeSlides(rawAssets, settings)
    } else if (shareUrl) {
        const fallback = immich.fetchOgImageFallback(shareUrl)
        if (fallback && fallback.length > 0) {
            images = fallback.map((u) => ({
                url: u,
                type: 'IMAGE',
                duration: 0,
            }))
            statusText = 'Loaded preview image from Immich.'
        } else {
            statusText = hasFallbacks
                ? 'Unable to load images from Immich or fallback albums.'
                : 'Unable to load images from Immich.'
        }
    } else {
        statusText = hasFallbacks
            ? 'Unable to load images from fallback albums.'
            : 'No valid Immich share URL configured.'
    }

    images = slides.formatSlideAssets(images, shareInfo)

    return e.json(200, {
        settings,
        images,
        shareInfo,
        statusText,
        albumName,
    })
})

// Route: GET /api/custom/settings
routerAdd('GET', '/api/custom/settings', (e) => {
    const validation = require(__hooks + '/lib/validation.js')
    const settingsRepo = require(__hooks + '/lib/settings_repo.js')

    const user = settingsRepo.getAuthUser(e)
    if (!user) {
        return e.json(401, { error: 'Authentication required' })
    }

    let settings = settingsRepo.getDefaultSettings()
    let albums = []
    try {
        const loaded = settingsRepo.getOrCreateUserSettings(user.id)
        settings = loaded.settings

        const albumRecords = $app.findRecordsByFilter(
            'flame_albums',
            'user = {:user}',
            'order,created',
            100,
            0,
            { user: user.id }
        )
        if (albumRecords && albumRecords.length > 0) {
            albums = albumRecords.map((rec) => {
                const amzUrl = rec.getString('amazon_url')
                const fallbackUrls = validation.parseFallbackUrls(
                    rec.getString('fallback_urls'),
                    amzUrl
                )
                return {
                    id: rec.id,
                    name: rec.getString('name'),
                    immich_url: rec.getString('immich_url'),
                    amazon_url: amzUrl,
                    fallback_urls: fallbackUrls,
                    order: rec.getInt('order'),
                }
            })
        }
    } catch (err) {
        console.error('[slideshow_api] Error loading settings:', err)
        return e.json(500, { error: 'Failed to load settings' })
    }

    return e.json(200, { settings, albums })
})

// Route: POST /api/custom/settings
routerAdd('POST', '/api/custom/settings', (e) => {
    const validation = require(__hooks + '/lib/validation.js')
    const settingsRepo = require(__hooks + '/lib/settings_repo.js')

    const user = settingsRepo.getAuthUser(e)
    if (!user) {
        return e.json(401, { error: 'Authentication required' })
    }

    let body = {}
    try {
        const info = e.requestInfo()
        if (info && info.body) body = info.body
    } catch (err) {
        return e.json(400, { error: 'Invalid request body' })
    }

    const COLOR_FIELDS = ['color_primary', 'color_accent', 'color_background']
    const BOOL_FIELDS = [
        'randomize',
        'prioritize_videos',
        'autoplay_fullscreen',
    ]
    const INT_FIELDS = [
        { key: 'latest_pin_count', fallback: 6, min: 0, max: 100 },
        { key: 'slide_interval', fallback: 7, min: 1, max: 3600 },
        { key: 'video_repeat_threshold', fallback: 5, min: 0, max: 60 },
        { key: 'video_repeat_count', fallback: 3, min: 1, max: 20 },
        { key: 'cache_ttl', fallback: 604800, min: 1, max: 365 * 86400 },
    ]

    function applyAlbumFields(record, payload, isCreate) {
        const cleanFallbacks =
            payload.fallback_urls !== undefined
                ? validation
                      .parseFallbackUrls(payload.fallback_urls)
                      .slice(0, 20)
                : null

        if (isCreate) {
            const name =
                typeof payload.name === 'string' && payload.name.trim()
                    ? payload.name.trim().slice(0, 120)
                    : 'Untitled Album'
            record.set('name', name)
            record.set(
                'immich_url',
                typeof payload.immich_url === 'string'
                    ? payload.immich_url.trim().slice(0, 2048)
                    : ''
            )
            record.set(
                'amazon_url',
                typeof payload.amazon_url === 'string'
                    ? payload.amazon_url.trim().slice(0, 2048)
                    : ''
            )
            record.set('fallback_urls', cleanFallbacks || [])
            record.set(
                'order',
                validation.parseIntWithDefault(payload.order, 0, 0)
            )
            return
        }
        if (typeof payload.name === 'string' && payload.name.trim()) {
            record.set('name', payload.name.trim().slice(0, 120))
        }
        if (payload.immich_url !== undefined) {
            record.set(
                'immich_url',
                typeof payload.immich_url === 'string'
                    ? payload.immich_url.trim().slice(0, 2048)
                    : ''
            )
        }
        if (payload.amazon_url !== undefined) {
            record.set(
                'amazon_url',
                typeof payload.amazon_url === 'string'
                    ? payload.amazon_url.trim().slice(0, 2048)
                    : ''
            )
        }
        if (cleanFallbacks !== null) {
            record.set('fallback_urls', cleanFallbacks)
        }
    }

    const action = body.action
    const actionHandlers = {
        save_settings: () => {
            const record = body.settings_id
                ? settingsRepo.findOwnedRecord(
                      'flame_settings',
                      body.settings_id,
                      user.id
                  )
                : settingsRepo.getOrCreateUserSettings(user.id).record
            if (!record) return e.json(403, { error: 'Forbidden' })

            for (const key of COLOR_FIELDS) {
                if (
                    body[key] !== undefined &&
                    validation.isValidHexColor(body[key])
                ) {
                    record.set(key, body[key].trim())
                }
            }
            for (const key of BOOL_FIELDS) {
                if (body[key] !== undefined) {
                    record.set(key, !!body[key])
                }
            }
            for (const field of INT_FIELDS) {
                if (body[field.key] !== undefined) {
                    record.set(
                        field.key,
                        validation.parseIntWithDefault(
                            body[field.key],
                            field.fallback,
                            field.min,
                            field.max
                        )
                    )
                }
            }

            if (body.active_album !== undefined) {
                if (body.active_album) {
                    const album = settingsRepo.findOwnedRecord(
                        'flame_albums',
                        body.active_album,
                        user.id
                    )
                    if (!album) return e.json(403, { error: 'Forbidden' })
                    record.set('active_album', album.id)
                } else {
                    record.set('active_album', null)
                }
            }
            $app.save(record)
            return e.json(200, { success: true })
        },

        create_album: () => {
            const collection = $app.findCollectionByNameOrId('flame_albums')
            const record = new Record(collection)
            record.set('user', user.id)
            applyAlbumFields(record, body, true)

            settingsRepo.getOrCreateUserSettings(user.id)
            $app.runInTransaction((txApp) => {
                txApp.save(record)
                const settingsRecords = txApp.findRecordsByFilter(
                    'flame_settings',
                    'user = {:user}',
                    '',
                    1,
                    0,
                    { user: user.id }
                )
                const settingsRec =
                    settingsRecords && settingsRecords.length
                        ? settingsRecords[0]
                        : null
                if (settingsRec && !settingsRec.getString('active_album')) {
                    settingsRec.set('active_album', record.id)
                    txApp.save(settingsRec)
                }
            })
            return e.json(200, { success: true, id: record.id })
        },

        update_album: () => {
            const record = settingsRepo.findOwnedRecord(
                'flame_albums',
                body.album_id,
                user.id
            )
            if (!record) return e.json(403, { error: 'Forbidden' })
            applyAlbumFields(record, body, false)
            $app.save(record)
            return e.json(200, { success: true })
        },

        delete_album: () => {
            const record = settingsRepo.findOwnedRecord(
                'flame_albums',
                body.album_id,
                user.id
            )
            if (!record) return e.json(403, { error: 'Forbidden' })

            $app.runInTransaction((txApp) => {
                txApp.delete(record)
                const settingsRecords = txApp.findRecordsByFilter(
                    'flame_settings',
                    'user = {:user}',
                    '',
                    1,
                    0,
                    { user: user.id }
                )
                const settingsRecord =
                    settingsRecords && settingsRecords.length
                        ? settingsRecords[0]
                        : null
                if (
                    settingsRecord &&
                    settingsRecord.getString('active_album') === body.album_id
                ) {
                    const albums = txApp.findRecordsByFilter(
                        'flame_albums',
                        'user = {:user}',
                        'order,created',
                        1,
                        0,
                        { user: user.id }
                    )
                    settingsRecord.set(
                        'active_album',
                        albums && albums.length > 0 ? albums[0].id : null
                    )
                    txApp.save(settingsRecord)
                }
            })
            return e.json(200, { success: true })
        },

        swap_albums: () => {
            if (
                Array.isArray(body.ordered_ids) &&
                body.ordered_ids.length > 0 &&
                body.ordered_ids.length <= 100
            ) {
                const uniqueIds = Array.from(
                    new Set(
                        body.ordered_ids.filter(
                            (id) => typeof id === 'string' && id.trim()
                        )
                    )
                )
                if (uniqueIds.length === 0) {
                    return e.json(400, { error: 'Invalid ordered_ids' })
                }
                const userAlbums = $app.findRecordsByFilter(
                    'flame_albums',
                    'user = {:user}',
                    '',
                    100,
                    0,
                    { user: user.id }
                )
                const albumById = new Map()
                for (let idx = 0; idx < userAlbums.length; idx++) {
                    albumById.set(userAlbums[idx].id, userAlbums[idx])
                }
                const recordsToUpdate = []
                for (let idx = 0; idx < uniqueIds.length; idx++) {
                    const rec = albumById.get(uniqueIds[idx])
                    if (!rec) return e.json(403, { error: 'Forbidden' })
                    if (rec.getInt('order') !== idx) {
                        recordsToUpdate.push({ rec, order: idx })
                    }
                }
                if (recordsToUpdate.length > 0) {
                    $app.runInTransaction((txApp) => {
                        for (let idx = 0; idx < recordsToUpdate.length; idx++) {
                            const item = recordsToUpdate[idx]
                            item.rec.set('order', item.order)
                            txApp.save(item.rec)
                        }
                    })
                }
                return e.json(200, { success: true })
            }

            const albumA = settingsRepo.findOwnedRecord(
                'flame_albums',
                body.albumA_id,
                user.id
            )
            const albumB = settingsRepo.findOwnedRecord(
                'flame_albums',
                body.albumB_id,
                user.id
            )
            if (!albumA || !albumB) return e.json(403, { error: 'Forbidden' })

            albumA.set(
                'order',
                validation.parseIntWithDefault(body.albumA_order, 0, 0)
            )
            albumB.set(
                'order',
                validation.parseIntWithDefault(body.albumB_order, 0, 0)
            )
            $app.runInTransaction((txApp) => {
                txApp.save(albumA)
                txApp.save(albumB)
            })
            return e.json(200, { success: true })
        },

        set_active_album: () => {
            let targetAlbumId = null
            if (body.album_id) {
                const album = settingsRepo.findOwnedRecord(
                    'flame_albums',
                    body.album_id,
                    user.id
                )
                if (!album) return e.json(403, { error: 'Forbidden' })
                targetAlbumId = album.id
            }
            const loaded = settingsRepo.getOrCreateUserSettings(user.id)
            if (loaded.record) {
                loaded.record.set('active_album', targetAlbumId)
                $app.save(loaded.record)
            }
            return e.json(200, { success: true })
        },
    }

    try {
        const handler =
            typeof action === 'string' &&
            Object.prototype.hasOwnProperty.call(actionHandlers, action)
                ? actionHandlers[action]
                : null
        if (!handler) {
            return e.json(400, { error: 'Unknown action' })
        }
        return handler()
    } catch (err) {
        console.error('[slideshow_api] Error processing settings action:', err)
        return e.json(500, { error: 'Failed to process settings action' })
    }
})
