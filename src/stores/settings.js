import { defineStore } from 'pinia'
import { ref } from 'vue'
import { pb } from '@/lib/pocketbase'
import { DEFAULT_SETTINGS, isValidHexColor } from '@/utils/settings'

export const useSettingsStore = defineStore('settings', () => {
    const isDarkMode = ref(localStorage.getItem('theme') !== 'light') // Default dark
    const settings = ref({ ...DEFAULT_SETTINGS, fallback_urls: [] })
    const albums = ref([])
    let pendingFetch = null
    let fetchGeneration = 0

    function resetSettings() {
        fetchGeneration++
        settings.value = { ...DEFAULT_SETTINGS, fallback_urls: [] }
        albums.value = []
        pendingFetch = null
        applyCustomColors()
    }

    function initTheme() {
        const saved = localStorage.getItem('theme') || 'dark'
        isDarkMode.value = saved === 'dark'
        applyTheme()
    }

    function toggleTheme() {
        isDarkMode.value = !isDarkMode.value
        const theme = isDarkMode.value ? 'dark' : 'light'
        localStorage.setItem('theme', theme)
        applyTheme()
    }

    function applyTheme() {
        const themeToken = isDarkMode.value ? 'yellowdark' : 'bumblebee'
        document.documentElement.setAttribute('data-theme', themeToken)
        document.documentElement.classList.toggle('dark', isDarkMode.value)
        applyCustomColors()
    }

    function applyCustomColors() {
        if (!isDarkMode.value) {
            // In light mode, light theme defaults take precedence
            document.body.style.setProperty('--color-background', '#FAF6EC')
            document.body.style.setProperty('--color-primary', '#1C1917')
            document.body.style.setProperty('--color-accent', '#EAB308')
        } else {
            document.body.style.setProperty(
                '--color-background',
                settings.value.color_background ||
                    DEFAULT_SETTINGS.color_background
            )
            document.body.style.setProperty(
                '--color-primary',
                settings.value.color_primary || DEFAULT_SETTINGS.color_primary
            )
            document.body.style.setProperty(
                '--color-accent',
                settings.value.color_accent || DEFAULT_SETTINGS.color_accent
            )
        }
    }

    function previewCustomColors(colors) {
        if (!isDarkMode.value || !colors) return
        const mappings = [
            ['--color-background', colors.color_background],
            ['--color-primary', colors.color_primary],
            ['--color-accent', colors.color_accent],
        ]
        for (const [cssVar, value] of mappings) {
            if (isValidHexColor(value)) {
                document.body.style.setProperty(cssVar, value.trim())
            }
        }
    }

    function syncSwCacheSettings(cacheTtl) {
        if (
            typeof navigator !== 'undefined' &&
            'serviceWorker' in navigator &&
            navigator.serviceWorker.controller
        ) {
            navigator.serviceWorker.controller.postMessage({
                type: 'UPDATE_SETTINGS_CACHE_TTL',
                cache_ttl: cacheTtl,
            })
        }
        if (typeof caches === 'undefined') return
        caches
            .open('pocket-frame-settings-cache')
            .then((cache) =>
                cache.put(
                    '/settings.json',
                    new Response(JSON.stringify({ cache_ttl: cacheTtl }), {
                        headers: { 'Content-Type': 'application/json' },
                    })
                )
            )
            .catch(() => {})
    }

    function setSettings(newSettings) {
        if (!newSettings) return
        settings.value = { ...settings.value, ...newSettings }
        applyCustomColors()
        syncSwCacheSettings(settings.value.cache_ttl)
    }

    function setAlbums(newAlbums) {
        albums.value = Array.isArray(newAlbums) ? newAlbums : []
    }

    function setActiveAlbumId(albumId) {
        settings.value = { ...settings.value, active_album: albumId || '' }
    }

    async function fetchSettingsAndAlbums() {
        if (pendingFetch) return pendingFetch
        const gen = fetchGeneration
        pendingFetch = (async () => {
            try {
                const res = await pb.send('/api/custom/settings', {
                    method: 'GET',
                })
                if (gen !== fetchGeneration || !pb.authStore.isValid) {
                    return res
                }
                if (res.settings) {
                    setSettings(res.settings)
                }
                if (res.albums) {
                    setAlbums(res.albums)
                }
                return res
            } finally {
                pendingFetch = null
            }
        })()
        return pendingFetch
    }

    async function postSettingsAction(action, payload = {}) {
        return await pb.send('/api/custom/settings', {
            method: 'POST',
            body: { action, ...payload },
        })
    }

    return {
        isDarkMode,
        settings,
        albums,
        initTheme,
        toggleTheme,
        applyTheme,
        applyCustomColors,
        previewCustomColors,
        setSettings,
        setAlbums,
        setActiveAlbumId,
        fetchSettingsAndAlbums,
        postSettingsAction,
        resetSettings,
    }
})
