// Custom API hook for Pocket Frame Slideshow and Settings
// Endpoints:
//   GET  /api/custom/slideshow
//   GET  /api/custom/settings
//   POST /api/custom/settings

routerAdd("GET", "/api/custom/slideshow", (e) => {
    const helpers = require(__hooks + '/lib/slideshow_helpers.js');
    const user = helpers.getAuthUser(e);
    if (!user) {
        return e.json(401, { error: "Authentication required" });
    }

    const log = () => {};
    helpers.evictExpiredCache();

    let settings = helpers.getDefaultSettings();
    try {
        const loaded = helpers.getOrCreateUserSettings(user.id);
        settings = loaded.settings;
        helpers.resolveActiveAlbum(user.id, loaded.record, settings);
    } catch (err) {
        console.error("[slideshow_api] Error loading settings:", err);
    }

    let rawAssets = [];
    let images = [];
    let statusText = 'Loading slideshow...';
    let albumName = settings.albumName || '';
    let shareInfo = null;
    const shareUrl = settings.search_engine || '';

    if (shareUrl) {
        const immichResult = helpers.fetchImmichAssets(shareUrl, settings, log);
        if (immichResult) {
            shareInfo = immichResult.shareInfo;
            if (immichResult.albumName) albumName = immichResult.albumName;
            if (immichResult.assets.length > 0) {
                rawAssets = immichResult.assets;
                statusText = immichResult.statusText;
            }
        }
    }

    if (rawAssets.length === 0 && settings.fallback_urls && settings.fallback_urls.length > 0) {
        const fallbackResult = helpers.fetchFallbackAssets(settings.fallback_urls, settings, log);
        if (fallbackResult) {
            rawAssets = fallbackResult.assets;
            albumName = fallbackResult.albumName;
            statusText = fallbackResult.statusText;
        }
    }

    if (rawAssets.length === 0 && !statusText.includes('fallback')) {
        statusText = (settings.fallback_urls && settings.fallback_urls.length > 0 && !shareUrl)
            ? 'Unable to load images from fallback albums.'
            : 'No valid Immich share URL configured.';
    }

    if (rawAssets.length > 0) {
        images = helpers.arrangeSlides(rawAssets, settings);
    } else if (shareUrl) {
        const fallback = helpers.fetchOgImageFallback(shareUrl, log);
        if (fallback && fallback.length > 0) {
            images = fallback.map(u => ({ url: u, type: 'IMAGE', duration: 0 }));
            statusText = 'Loaded preview image from Immich.';
        } else {
            statusText = 'Unable to load images from Immich.';
        }
    }

    images = helpers.formatSlideAssets(images, shareInfo);

    return e.json(200, {
        settings,
        images,
        shareInfo,
        statusText,
        albumName
    });
});

// Route: GET /api/custom/settings
routerAdd("GET", "/api/custom/settings", (e) => {
    const helpers = require(__hooks + '/lib/slideshow_helpers.js');
    const user = helpers.getAuthUser(e);
    if (!user) {
        return e.json(401, { error: "Authentication required" });
    }

    let settings = helpers.getDefaultSettings();
    let albums = [];
    try {
        const loaded = helpers.getOrCreateUserSettings(user.id);
        settings = loaded.settings;

        const albumRecords = $app.findRecordsByFilter("flame_albums", "user = {:user}", "order,created", 100, 0, { user: user.id });
        if (albumRecords && albumRecords.length > 0) {
            albums = albumRecords.map(rec => {
                const amzUrl = rec.getString("amazon_url");
                const fallbackUrls = helpers.parseFallbackUrls(rec.getString("fallback_urls"), amzUrl);
                return {
                    id: rec.id,
                    name: rec.getString("name"),
                    immich_url: rec.getString("immich_url"),
                    amazon_url: amzUrl,
                    fallback_urls: fallbackUrls,
                    order: rec.getInt("order")
                };
            });
        }
    } catch (err) {
        return e.json(500, { error: err.message });
    }

    return e.json(200, { settings, albums });
});

// Route: POST /api/custom/settings
routerAdd("POST", "/api/custom/settings", (e) => {
    const helpers = require(__hooks + '/lib/slideshow_helpers.js');
    const user = helpers.getAuthUser(e);
    if (!user) {
        return e.json(401, { error: "Authentication required" });
    }

    let body = {};
    try {
        const info = e.requestInfo();
        if (info && info.body) body = info.body;
    } catch (err) {
        return e.json(400, { error: "Invalid request body" });
    }

    const action = body.action;
    const actionHandlers = {
        save_settings: () => {
            const record = body.settings_id
                ? helpers.findOwnedRecord("flame_settings", body.settings_id, user.id)
                : helpers.getOrCreateUserSettings(user.id).record;
            if (!record) return e.json(403, { error: "Forbidden" });

            if (body.color_primary !== undefined && helpers.isValidHexColor(body.color_primary)) {
                record.set("color_primary", body.color_primary.trim());
            }
            if (body.color_accent !== undefined && helpers.isValidHexColor(body.color_accent)) {
                record.set("color_accent", body.color_accent.trim());
            }
            if (body.color_background !== undefined && helpers.isValidHexColor(body.color_background)) {
                record.set("color_background", body.color_background.trim());
            }
            if (body.randomize !== undefined) record.set("randomize", !!body.randomize);
            if (body.prioritize_videos !== undefined) record.set("prioritize_videos", !!body.prioritize_videos);
            if (body.autoplay_fullscreen !== undefined) record.set("autoplay_fullscreen", !!body.autoplay_fullscreen);
            if (body.latest_pin_count !== undefined) record.set("latest_pin_count", helpers.parseIntWithDefault(body.latest_pin_count, 6, 0));
            if (body.slide_interval !== undefined) record.set("slide_interval", helpers.parseIntWithDefault(body.slide_interval, 7, 1));
            if (body.video_repeat_threshold !== undefined) record.set("video_repeat_threshold", helpers.parseIntWithDefault(body.video_repeat_threshold, 5, 0));
            if (body.video_repeat_count !== undefined) record.set("video_repeat_count", helpers.parseIntWithDefault(body.video_repeat_count, 3, 1));
            if (body.cache_ttl !== undefined) record.set("cache_ttl", helpers.parseIntWithDefault(body.cache_ttl, 604800, 1));

            if (body.active_album !== undefined) {
                if (body.active_album) {
                    const album = helpers.findOwnedRecord("flame_albums", body.active_album, user.id);
                    if (!album) return e.json(403, { error: "Forbidden" });
                    record.set("active_album", album.id);
                } else {
                    record.set("active_album", null);
                }
            }
            $app.save(record);
            return e.json(200, { success: true });
        },

        create_album: () => {
            const collection = $app.findCollectionByNameOrId("flame_albums");
            const record = new Record(collection);
            record.set("user", user.id);
            record.set("name", (typeof body.name === 'string' && body.name.trim()) ? body.name.trim() : "Untitled Album");
            record.set("immich_url", typeof body.immich_url === 'string' ? body.immich_url.trim() : "");
            record.set("amazon_url", typeof body.amazon_url === 'string' ? body.amazon_url.trim() : "");
            record.set("fallback_urls", helpers.parseFallbackUrls(body.fallback_urls));
            record.set("order", helpers.parseIntWithDefault(body.order, 0, 0));
            $app.save(record);
            return e.json(200, { success: true, id: record.id });
        },

        update_album: () => {
            const record = helpers.findOwnedRecord("flame_albums", body.album_id, user.id);
            if (!record) return e.json(403, { error: "Forbidden" });

            if (body.name !== undefined && typeof body.name === 'string' && body.name.trim()) {
                record.set("name", body.name.trim());
            }
            if (body.immich_url !== undefined) {
                record.set("immich_url", typeof body.immich_url === 'string' ? body.immich_url.trim() : "");
            }
            if (body.amazon_url !== undefined) {
                record.set("amazon_url", typeof body.amazon_url === 'string' ? body.amazon_url.trim() : "");
            }
            if (body.fallback_urls !== undefined) {
                record.set("fallback_urls", helpers.parseFallbackUrls(body.fallback_urls));
            }
            $app.save(record);
            return e.json(200, { success: true });
        },

        delete_album: () => {
            const record = helpers.findOwnedRecord("flame_albums", body.album_id, user.id);
            if (!record) return e.json(403, { error: "Forbidden" });

            $app.delete(record);
            const loaded = helpers.getOrCreateUserSettings(user.id);
            const settingsRecord = loaded.record;
            if (settingsRecord && settingsRecord.getString("active_album") === body.album_id) {
                const albums = $app.findRecordsByFilter("flame_albums", "user = {:user}", "order,created", 1, 0, { user: user.id });
                settingsRecord.set("active_album", albums && albums.length > 0 ? albums[0].id : null);
                $app.save(settingsRecord);
            }
            return e.json(200, { success: true });
        },

        swap_albums: () => {
            if (body.ordered_ids && typeof body.ordered_ids.length === 'number' && body.ordered_ids.length > 0) {
                const recordsToUpdate = [];
                for (let idx = 0; idx < body.ordered_ids.length; idx++) {
                    const rec = helpers.findOwnedRecord("flame_albums", body.ordered_ids[idx], user.id);
                    if (!rec) return e.json(403, { error: "Forbidden" });
                    recordsToUpdate.push({ rec, order: idx });
                }
                for (let idx = 0; idx < recordsToUpdate.length; idx++) {
                    const item = recordsToUpdate[idx];
                    item.rec.set("order", item.order);
                    $app.save(item.rec);
                }
                return e.json(200, { success: true });
            }

            const albumA = helpers.findOwnedRecord("flame_albums", body.albumA_id, user.id);
            const albumB = helpers.findOwnedRecord("flame_albums", body.albumB_id, user.id);
            if (!albumA || !albumB) return e.json(403, { error: "Forbidden" });

            albumA.set("order", helpers.parseIntWithDefault(body.albumA_order, 0, 0));
            albumB.set("order", helpers.parseIntWithDefault(body.albumB_order, 0, 0));
            $app.save(albumA);
            $app.save(albumB);
            return e.json(200, { success: true });
        },

        set_active_album: () => {
            let targetAlbumId = null;
            if (body.album_id) {
                const album = helpers.findOwnedRecord("flame_albums", body.album_id, user.id);
                if (!album) return e.json(403, { error: "Forbidden" });
                targetAlbumId = album.id;
            }
            const loaded = helpers.getOrCreateUserSettings(user.id);
            if (loaded.record) {
                loaded.record.set("active_album", targetAlbumId);
                $app.save(loaded.record);
            }
            return e.json(200, { success: true });
        }
    };

    try {
        const handler = actionHandlers[action];
        if (!handler) {
            return e.json(400, { error: "Unknown action: " + action });
        }
        return handler();
    } catch (err) {
        return e.json(500, { error: err.message });
    }
});
