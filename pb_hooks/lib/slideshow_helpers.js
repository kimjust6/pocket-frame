// Facade re-exporting all slideshow & settings helpers for backwards compatibility

const validation = require(__hooks + '/lib/validation.js')
const cache = require(__hooks + '/lib/cache.js')
const settingsRepo = require(__hooks + '/lib/settings_repo.js')
const immich = require(__hooks + '/lib/immich.js')
const fallbackProviders = require(__hooks + '/lib/fallback_providers.js')
const slides = require(__hooks + '/lib/slides.js')

module.exports = Object.assign(
    {},
    validation,
    cache,
    settingsRepo,
    immich,
    fallbackProviders,
    slides
)
