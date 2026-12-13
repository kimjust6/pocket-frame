<template>
    <div class="mx-auto min-h-screen max-w-3xl px-4 py-8 pt-20">
        <!-- Top Title Bar -->
        <div
            class="border-[color:var(--color-primary)]/10 mb-8 flex items-center justify-between border-b pb-4"
        >
            <router-link
                to="/"
                class="btn btn-ghost btn-sm -ml-1 gap-1.5 pl-0 text-xs hover:text-[color:var(--color-accent)]"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M15 19l-7-7 7-7"
                    />
                </svg>
                Back to Slideshow
            </router-link>
            <h1 class="text-xl font-extrabold tracking-tight">
                Slideshow Settings
            </h1>
        </div>

        <div
            class="bg-[color:var(--color-primary)]/5 border-[color:var(--color-primary)]/10 space-y-8 rounded-xl border p-6"
        >
            <!-- 1. ALBUMS & SOURCES SECTION -->
            <AlbumManager />

            <!-- 2. COLOR SETTINGS SECTION -->
            <div class="space-y-4">
                <h2
                    class="border-[color:var(--color-primary)]/10 border-b pb-2 text-base font-bold text-[color:var(--color-accent)]"
                >
                    Color Branding
                </h2>
                <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div
                        v-for="field in colorFields"
                        :key="field.key"
                        class="space-y-1.5"
                    >
                        <label
                            :for="`setting-${field.key}`"
                            class="text-xs font-semibold"
                            >{{ field.label }}</label
                        >
                        <div class="flex items-center gap-2">
                            <input
                                type="color"
                                :aria-label="`${field.label} picker`"
                                :value="toColorPickerHex(form[field.key])"
                                @input="onColorPickerInput(field.key, $event)"
                                class="h-8 w-10 cursor-pointer rounded border border-base-300 bg-transparent p-0"
                            />
                            <input
                                :id="`setting-${field.key}`"
                                type="text"
                                v-model="form[field.key]"
                                @input="previewColors"
                                class="input input-sm input-bordered flex-1 bg-base-100 font-mono text-xs text-base-content"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <!-- 3. SLIDESHOW CONFIGURATION SECTION -->
            <div class="space-y-4">
                <h2
                    class="border-[color:var(--color-primary)]/10 border-b pb-2 text-base font-bold text-[color:var(--color-accent)]"
                >
                    Slideshow Timing & Behavior
                </h2>

                <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div
                        v-for="field in numberFields"
                        :key="field.key"
                        class="space-y-1"
                    >
                        <label
                            :for="`setting-${field.key}`"
                            class="text-xs font-semibold"
                            >{{ field.label }}</label
                        >
                        <input
                            :id="`setting-${field.key}`"
                            type="number"
                            v-model.number="form[field.key]"
                            :min="field.min"
                            :max="field.max"
                            class="input input-sm input-bordered w-full bg-base-100 text-base-content"
                        />
                        <span
                            v-if="field.hint"
                            class="text-[10px] opacity-60"
                            >{{ field.hint }}</span
                        >
                    </div>

                    <div class="space-y-1">
                        <label
                            for="setting-cache_days"
                            class="text-xs font-semibold"
                            >Cache Duration (days)</label
                        >
                        <input
                            id="setting-cache_days"
                            type="number"
                            v-model.number="cacheDaysInput"
                            min="1"
                            max="365"
                            class="input input-sm input-bordered w-full bg-base-100 text-base-content"
                        />
                    </div>
                </div>

                <!-- Toggle Checkboxes -->
                <div class="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
                    <label
                        v-for="toggle in toggleFields"
                        :key="toggle.key"
                        class="flex cursor-pointer items-center gap-2 text-xs font-medium"
                    >
                        <input
                            type="checkbox"
                            v-model="form[toggle.key]"
                            class="checkbox-primary checkbox checkbox-sm"
                        />
                        <span>{{ toggle.label }}</span>
                    </label>
                </div>
            </div>

            <!-- 4. ACTION BUTTONS -->
            <div
                class="border-[color:var(--color-primary)]/10 flex items-center justify-end gap-3 border-t pt-4"
            >
                <button
                    type="button"
                    @click="applySettings"
                    :disabled="isSaving"
                    class="btn btn-outline btn-sm rounded-xl px-5"
                >
                    Apply
                </button>
                <button
                    type="button"
                    @click="saveSettingsAndRedirect"
                    :disabled="isSaving"
                    class="btn btn-primary btn-sm rounded-xl px-6 font-bold text-[color:var(--color-background)]"
                >
                    <span
                        v-if="isSaving"
                        class="loading loading-spinner loading-xs"
                    ></span>
                    Save & View Slideshow
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, reactive, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import AlbumManager from '@/components/AlbumManager.vue'
import { useSettingsStore } from '@/stores/settings'
import { useToastStore } from '@/stores/toast'
import {
    DEFAULT_SETTINGS,
    isValidHexColor,
    parseIntWithDefault,
} from '@/utils/settings'

const router = useRouter()
const settingsStore = useSettingsStore()
const toastStore = useToastStore()

const isSaving = ref(false)
const cacheDaysInput = ref(7)
let isFormDirty = false
let isSyncingFromStore = false

const form = reactive({
    color_primary: DEFAULT_SETTINGS.color_primary,
    color_accent: DEFAULT_SETTINGS.color_accent,
    color_background: DEFAULT_SETTINGS.color_background,
    slide_interval: DEFAULT_SETTINGS.slide_interval,
    latest_pin_count: DEFAULT_SETTINGS.latest_pin_count,
    video_repeat_threshold: DEFAULT_SETTINGS.video_repeat_threshold,
    video_repeat_count: DEFAULT_SETTINGS.video_repeat_count,
    randomize: DEFAULT_SETTINGS.randomize,
    prioritize_videos: DEFAULT_SETTINGS.prioritize_videos,
    autoplay_fullscreen: DEFAULT_SETTINGS.autoplay_fullscreen,
})

function syncFormFromStore(s) {
    if (!s) return
    isSyncingFromStore = true
    form.color_primary = s.color_primary || DEFAULT_SETTINGS.color_primary
    form.color_accent = s.color_accent || DEFAULT_SETTINGS.color_accent
    form.color_background =
        s.color_background || DEFAULT_SETTINGS.color_background
    form.slide_interval = s.slide_interval ?? DEFAULT_SETTINGS.slide_interval
    form.latest_pin_count =
        s.latest_pin_count ?? DEFAULT_SETTINGS.latest_pin_count
    form.video_repeat_threshold =
        s.video_repeat_threshold ?? DEFAULT_SETTINGS.video_repeat_threshold
    form.video_repeat_count =
        s.video_repeat_count ?? DEFAULT_SETTINGS.video_repeat_count
    form.randomize = !!s.randomize
    form.prioritize_videos = !!s.prioritize_videos
    form.autoplay_fullscreen = !!s.autoplay_fullscreen
    cacheDaysInput.value = Math.max(
        1,
        Math.round((s.cache_ttl || DEFAULT_SETTINGS.cache_ttl) / 86400)
    )
    isSyncingFromStore = false
}

watch(
    [form, cacheDaysInput],
    () => {
        if (!isSyncingFromStore) {
            isFormDirty = true
        }
    },
    { deep: true, flush: 'sync' }
)

watch(
    () => settingsStore.settings,
    (s) => {
        if (!isFormDirty) {
            syncFormFromStore(s)
        }
    },
    { immediate: true }
)

function toColorPickerHex(value) {
    if (typeof value !== 'string') return '#000000'
    const hex = value.trim()
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex
    if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
        return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    }
    if (/^#[0-9a-fA-F]{8}$/.test(hex)) return hex.slice(0, 7)
    return '#000000'
}

function onColorPickerInput(key, event) {
    form[key] = event.target.value
    previewColors()
}

function previewColors() {
    settingsStore.previewCustomColors(form)
}

const colorFields = [
    { key: 'color_primary', label: 'Primary Color' },
    { key: 'color_accent', label: 'Accent Color' },
    { key: 'color_background', label: 'Background Color' },
]

const numberFields = [
    {
        key: 'slide_interval',
        label: 'Slide Interval (seconds)',
        min: 1,
        max: 3600,
    },
    {
        key: 'latest_pin_count',
        label: 'Latest Pin Count',
        min: 0,
        max: 100,
        hint: 'Number of recent items to keep at the start.',
    },
    {
        key: 'video_repeat_threshold',
        label: 'Video Repeat Threshold (seconds)',
        min: 0,
        max: 60,
        hint: 'Videos shorter than this will loop before advancing.',
    },
    { key: 'video_repeat_count', label: 'Video Repeat Count', min: 1, max: 20 },
]

const toggleFields = [
    { key: 'randomize', label: 'Shuffle / Randomize' },
    { key: 'prioritize_videos', label: 'Prioritize Videos' },
    { key: 'autoplay_fullscreen', label: 'Kiosk Mode (Prompt Fullscreen)' },
]

async function performSave() {
    for (const field of colorFields) {
        if (!isValidHexColor(form[field.key])) {
            toastStore.warning(`Invalid hex color for ${field.label}.`)
            return false
        }
    }

    isSaving.value = true
    try {
        const updatedSettings = {
            color_primary: form.color_primary.trim(),
            color_accent: form.color_accent.trim(),
            color_background: form.color_background.trim(),
            randomize: !!form.randomize,
            prioritize_videos: !!form.prioritize_videos,
            autoplay_fullscreen: !!form.autoplay_fullscreen,
            latest_pin_count: parseIntWithDefault(
                form.latest_pin_count,
                DEFAULT_SETTINGS.latest_pin_count,
                0,
                100
            ),
            slide_interval: parseIntWithDefault(
                form.slide_interval,
                DEFAULT_SETTINGS.slide_interval,
                1,
                3600
            ),
            video_repeat_threshold: parseIntWithDefault(
                form.video_repeat_threshold,
                DEFAULT_SETTINGS.video_repeat_threshold,
                0,
                60
            ),
            video_repeat_count: parseIntWithDefault(
                form.video_repeat_count,
                DEFAULT_SETTINGS.video_repeat_count,
                1,
                20
            ),
            cache_ttl:
                parseIntWithDefault(cacheDaysInput.value, 7, 1, 365) * 86400,
            active_album: settingsStore.settings.active_album || null,
        }
        await settingsStore.postSettingsAction('save_settings', {
            settings_id: settingsStore.settings.id,
            ...updatedSettings,
        })
        isFormDirty = false
        settingsStore.setSettings(updatedSettings)
        return true
    } catch (err) {
        toastStore.error('Failed to save settings: ' + err.message)
        return false
    } finally {
        isSaving.value = false
    }
}

async function applySettings() {
    const ok = await performSave()
    if (ok) {
        toastStore.success('Settings applied successfully!')
    }
}

let redirectTimeoutId = null

async function saveSettingsAndRedirect() {
    const ok = await performSave()
    if (ok) {
        toastStore.success('Settings saved! Redirecting to slideshow...')
        if (redirectTimeoutId) clearTimeout(redirectTimeoutId)
        redirectTimeoutId = setTimeout(() => {
            redirectTimeoutId = null
            router.push('/')
        }, 400)
    }
}

onUnmounted(() => {
    if (redirectTimeoutId) {
        clearTimeout(redirectTimeoutId)
        redirectTimeoutId = null
    }
    settingsStore.applyCustomColors()
})

onMounted(async () => {
    try {
        await settingsStore.fetchSettingsAndAlbums()
    } catch (err) {
        toastStore.error('Error loading settings.')
    }
})
</script>
