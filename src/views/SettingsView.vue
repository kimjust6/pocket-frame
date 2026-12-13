<template>
    <div class="mx-auto min-h-screen max-w-3xl px-4 py-8 pt-20">
        <!-- Top Title Bar -->
        <div class="border-[color:var(--color-primary)]/10 mb-8 flex items-center justify-between border-b pb-4">
            <router-link
                to="/"
                class="btn btn-ghost btn-sm -ml-1 pl-0 text-xs hover:text-[color:var(--color-accent)] gap-1.5"
            >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                </svg>
                Back to Slideshow
            </router-link>
            <h1 class="text-xl font-extrabold tracking-tight">
                Slideshow Settings
            </h1>
        </div>

        <div class="bg-[color:var(--color-primary)]/5 border-[color:var(--color-primary)]/10 space-y-8 rounded-xl border p-6">
            <!-- 1. ALBUMS & SOURCES SECTION -->
            <AlbumManager />

            <!-- 2. COLOR SETTINGS SECTION -->
            <div class="space-y-4">
                <h2 class="text-base font-bold text-[color:var(--color-accent)] border-b border-[color:var(--color-primary)]/10 pb-2">
                    Color Branding
                </h2>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div v-for="field in colorFields" :key="field.key" class="space-y-1.5">
                        <label class="text-xs font-semibold">{{ field.label }}</label>
                        <div class="flex items-center gap-2">
                            <input
                                type="color"
                                v-model="form[field.key]"
                                @input="previewColors"
                                class="h-8 w-10 cursor-pointer rounded border border-base-300 bg-transparent p-0"
                            />
                            <input
                                type="text"
                                v-model="form[field.key]"
                                @input="previewColors"
                                class="input input-bordered input-sm flex-1 font-mono text-xs bg-base-100 text-base-content"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <!-- 3. SLIDESHOW CONFIGURATION SECTION -->
            <div class="space-y-4">
                <h2 class="text-base font-bold text-[color:var(--color-accent)] border-b border-[color:var(--color-primary)]/10 pb-2">
                    Slideshow Timing & Behavior
                </h2>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div v-for="field in numberFields" :key="field.key" class="space-y-1">
                        <label class="text-xs font-semibold">{{ field.label }}</label>
                        <input
                            type="number"
                            v-model.number="form[field.key]"
                            :min="field.min"
                            :max="field.max"
                            class="input input-bordered input-sm w-full bg-base-100 text-base-content"
                        />
                        <span v-if="field.hint" class="text-[10px] opacity-60">{{ field.hint }}</span>
                    </div>

                    <div class="space-y-1">
                        <label class="text-xs font-semibold">Cache Duration (days)</label>
                        <input
                            type="number"
                            v-model.number="cacheDaysInput"
                            min="1"
                            max="365"
                            class="input input-bordered input-sm w-full bg-base-100 text-base-content"
                        />
                    </div>
                </div>

                <!-- Toggle Checkboxes -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    <label
                        v-for="toggle in toggleFields"
                        :key="toggle.key"
                        class="cursor-pointer flex items-center gap-2 text-xs font-medium"
                    >
                        <input
                            type="checkbox"
                            v-model="form[toggle.key]"
                            class="checkbox checkbox-sm checkbox-primary"
                        />
                        <span>{{ toggle.label }}</span>
                    </label>
                </div>
            </div>

            <!-- 4. ACTION BUTTONS -->
            <div class="flex justify-end items-center gap-3 pt-4 border-t border-[color:var(--color-primary)]/10">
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
                    class="btn btn-primary btn-sm rounded-xl px-6 text-[color:var(--color-background)] font-bold"
                >
                    <span v-if="isSaving" class="loading loading-spinner loading-xs"></span>
                    Save & View Slideshow
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, reactive, watch, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import AlbumManager from '@/components/AlbumManager.vue';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';

const router = useRouter();
const settingsStore = useSettingsStore();
const toastStore = useToastStore();

const isSaving = ref(false);
const cacheDaysInput = ref(7);
let isFormDirty = false;
let isSyncingFromStore = false;

const form = reactive({
    color_primary: '#d9d9d9',
    color_accent: '#50fbc2',
    color_background: '#282525',
    slide_interval: 7,
    latest_pin_count: 6,
    video_repeat_threshold: 5,
    video_repeat_count: 3,
    randomize: false,
    prioritize_videos: false,
    autoplay_fullscreen: false,
});

function syncFormFromStore(s) {
    if (!s) return;
    isSyncingFromStore = true;
    form.color_primary = s.color_primary || '#d9d9d9';
    form.color_accent = s.color_accent || '#50fbc2';
    form.color_background = s.color_background || '#282525';
    form.slide_interval = s.slide_interval ?? 7;
    form.latest_pin_count = s.latest_pin_count ?? 6;
    form.video_repeat_threshold = s.video_repeat_threshold ?? 5;
    form.video_repeat_count = s.video_repeat_count ?? 3;
    form.randomize = !!s.randomize;
    form.prioritize_videos = !!s.prioritize_videos;
    form.autoplay_fullscreen = !!s.autoplay_fullscreen;
    cacheDaysInput.value = Math.max(1, Math.round((s.cache_ttl || 604800) / 86400));
    isSyncingFromStore = false;
}

watch(
    [form, cacheDaysInput],
    () => {
        if (!isSyncingFromStore) {
            isFormDirty = true;
        }
    },
    { deep: true, flush: 'sync' }
);

watch(
    () => settingsStore.settings,
    (s) => {
        if (!isFormDirty) {
            syncFormFromStore(s);
        }
    },
    { immediate: true }
);

function isValidHexColor(value) {
    return typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim());
}

function previewColors() {
    if (!settingsStore.isDarkMode) return;
    if (isValidHexColor(form.color_background)) {
        document.body.style.setProperty('--color-background', form.color_background.trim());
    }
    if (isValidHexColor(form.color_primary)) {
        document.body.style.setProperty('--color-primary', form.color_primary.trim());
    }
    if (isValidHexColor(form.color_accent)) {
        document.body.style.setProperty('--color-accent', form.color_accent.trim());
    }
}

const colorFields = [
    { key: 'color_primary', label: 'Primary Color' },
    { key: 'color_accent', label: 'Accent Color' },
    { key: 'color_background', label: 'Background Color' },
];

const numberFields = [
    { key: 'slide_interval', label: 'Slide Interval (seconds)', min: 1, max: 3600 },
    { key: 'latest_pin_count', label: 'Latest Pin Count', min: 0, max: 100, hint: 'Number of recent items to keep at the start.' },
    { key: 'video_repeat_threshold', label: 'Video Repeat Threshold (seconds)', min: 0, max: 60, hint: 'Videos shorter than this will loop before advancing.' },
    { key: 'video_repeat_count', label: 'Video Repeat Count', min: 1, max: 20 },
];

const toggleFields = [
    { key: 'randomize', label: 'Shuffle / Randomize' },
    { key: 'prioritize_videos', label: 'Prioritize Videos' },
    { key: 'autoplay_fullscreen', label: 'Kiosk Mode (Prompt Fullscreen)' },
];

function parseIntSetting(value, fallback, minValue) {
    const parsed = parseInt(value, 10);
    if (Number.isNaN(parsed) || (typeof minValue === 'number' && parsed < minValue)) {
        return fallback;
    }
    return parsed;
}

async function performSave() {
    for (const field of colorFields) {
        if (!isValidHexColor(form[field.key])) {
            toastStore.warning(`Invalid hex color for ${field.label}.`);
            return false;
        }
    }

    isSaving.value = true;
    try {
        const updatedSettings = {
            color_primary: form.color_primary.trim(),
            color_accent: form.color_accent.trim(),
            color_background: form.color_background.trim(),
            randomize: !!form.randomize,
            prioritize_videos: !!form.prioritize_videos,
            autoplay_fullscreen: !!form.autoplay_fullscreen,
            latest_pin_count: parseIntSetting(form.latest_pin_count, 6, 0),
            slide_interval: parseIntSetting(form.slide_interval, 7, 1),
            video_repeat_threshold: parseIntSetting(form.video_repeat_threshold, 5, 0),
            video_repeat_count: parseIntSetting(form.video_repeat_count, 3, 1),
            cache_ttl: parseIntSetting(cacheDaysInput.value, 7, 1) * 86400,
            active_album: settingsStore.settings.active_album || null
        };
        await settingsStore.postSettingsAction('save_settings', {
            settings_id: settingsStore.settings.id,
            ...updatedSettings
        });
        isFormDirty = false;
        settingsStore.setSettings(updatedSettings);
        return true;
    } catch (err) {
        toastStore.error('Failed to save settings: ' + err.message);
        return false;
    } finally {
        isSaving.value = false;
    }
}

async function applySettings() {
    const ok = await performSave();
    if (ok) {
        toastStore.success('Settings applied successfully!');
    }
}

let redirectTimeoutId = null;

async function saveSettingsAndRedirect() {
    const ok = await performSave();
    if (ok) {
        toastStore.success('Settings saved! Redirecting to slideshow...');
        if (redirectTimeoutId) clearTimeout(redirectTimeoutId);
        redirectTimeoutId = setTimeout(() => {
            redirectTimeoutId = null;
            router.push('/');
        }, 400);
    }
}

onUnmounted(() => {
    if (redirectTimeoutId) {
        clearTimeout(redirectTimeoutId);
        redirectTimeoutId = null;
    }
    settingsStore.applyCustomColors();
});

onMounted(async () => {
    try {
        await settingsStore.fetchSettingsAndAlbums();
    } catch (err) {
        toastStore.error('Error loading settings.');
    }
});
</script>
