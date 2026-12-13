<template>
    <div
        class="fixed inset-0 h-screen w-screen select-none overflow-hidden bg-black"
        :class="{ 'cursor-none': !showControls }"
        @mousemove="keepControlsAlive()"
        @click="keepControlsAlive()"
        @touchstart="handleTouchStart"
        @touchmove="onTouchMove($event)"
        @touchend="onTouchEnd($event)"
    >
        <!-- Active Slide (Instant Cut, No Slide Animation) -->
        <div
            v-if="currentImage && !showKioskOverlay"
            class="absolute inset-0 flex h-full w-full items-center justify-center overflow-hidden bg-black"
        >
            <!-- Image Slide -->
            <img
                v-if="currentImage.type !== 'VIDEO'"
                :key="`${currentIndex}-${currentImage.url}`"
                :src="currentImage.url"
                :alt="`Slide ${currentIndex + 1}`"
                fetchpriority="high"
                @load="onImageLoad"
                @error="onImageError"
                class="relative z-10 h-full w-full object-contain"
                referrerpolicy="no-referrer"
            />
            <!-- Video Slide -->
            <video
                v-else
                ref="currentVideoRef"
                :key="`${currentIndex}-${currentImage.url}`"
                :src="currentImage.url"
                preload="auto"
                muted
                playsinline
                :controls="showControls && userInteracted"
                @canplay="handleVideoCanPlay"
                @ended="onVideoEnded"
                @error="onVideoError"
                class="pointer-events-auto relative z-10 h-full w-full object-contain"
                referrerpolicy="no-referrer"
            ></video>
        </div>

        <!-- Empty State -->
        <div
            v-if="images.length === 0 && !isLoading"
            class="absolute inset-0 z-10 flex flex-col items-center justify-center space-y-4 px-6 text-center text-white"
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-16 w-16 text-primary opacity-40"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.5"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
            </svg>
            <p class="max-w-md text-sm opacity-75">{{ emptyMessage }}</p>
            <router-link
                to="/settings"
                class="btn btn-primary btn-sm rounded-xl"
            >
                Configure Albums
            </router-link>
        </div>

        <!-- Loading Spinner -->
        <div
            v-if="isLoading"
            class="absolute inset-0 z-30 flex items-center justify-center bg-black/60"
        >
            <div class="flex flex-col items-center gap-3 text-white">
                <span
                    class="loading loading-spinner loading-lg text-primary"
                ></span>
                <p class="text-xs uppercase tracking-wider opacity-75">
                    {{ statusText }}
                </p>
            </div>
        </div>

        <!-- Top Control Overlay -->
        <transition
            enter-active-class="transition ease-out duration-300"
            enter-from-class="-translate-y-full opacity-0"
            enter-to-class="translate-y-0 opacity-100"
            leave-active-class="transition ease-in duration-300"
            leave-from-class="translate-y-0 opacity-100"
            leave-to-class="-translate-y-full opacity-0"
        >
            <div
                v-show="showControls"
                class="pointer-events-none absolute inset-x-0 top-0 z-20 flex select-none items-start justify-between bg-gradient-to-b from-black/90 via-black/50 to-transparent p-6 text-white"
            >
                <router-link
                    to="/"
                    class="pointer-events-auto block cursor-pointer select-none hover:opacity-90"
                >
                    <h1
                        class="text-xl font-bold tracking-tight text-white drop-shadow-md"
                    >
                        {{ albumName || 'Pocket Frame' }}
                    </h1>
                    <p class="mt-0.5 text-xs opacity-75 drop-shadow-sm">
                        {{ statusText }}
                    </p>
                </router-link>
                <div class="pointer-events-auto flex items-center gap-3">
                    <button
                        type="button"
                        @click="toggleFullscreen"
                        class="flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold text-white opacity-90 shadow-lg drop-shadow-sm backdrop-blur-md transition-all hover:border-white hover:bg-white/10"
                        :aria-label="
                            isFullscreen
                                ? 'Exit Fullscreen'
                                : 'Enter Fullscreen'
                        "
                        title="Toggle Fullscreen"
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
                                :d="
                                    isFullscreen
                                        ? 'M4 4h4v4H4zm12 0h4v4h-4zM4 16h4v4H4zm12 0h4v4h-4z'
                                        : 'M4 8V4h4M16 4h4v4M4 16v4h4M20 16v4h-4'
                                "
                            />
                        </svg>
                        <span>{{
                            isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'
                        }}</span>
                    </button>
                    <router-link
                        to="/settings"
                        class="rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold text-white opacity-90 shadow-lg drop-shadow-sm backdrop-blur-md transition-all hover:border-white hover:bg-white/10"
                    >
                        Settings
                    </router-link>
                </div>
            </div>
        </transition>

        <!-- Left & Right Navigation Arrows -->
        <transition
            v-for="nav in navButtons"
            :key="nav.direction"
            enter-active-class="transition ease-out duration-300"
            :enter-from-class="nav.slideClass"
            enter-to-class="translate-x-0 opacity-100"
            leave-active-class="transition ease-in duration-300"
            leave-from-class="translate-x-0 opacity-100"
            :leave-to-class="nav.slideClass"
        >
            <div
                v-show="showControls && images.length > 1"
                :class="nav.positionClass"
                class="pointer-events-auto absolute top-1/2 z-20 -translate-y-1/2"
            >
                <button
                    type="button"
                    @click="nav.action"
                    class="flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-black/40 text-white shadow-lg backdrop-blur-md transition-all hover:bg-black/60 active:scale-95"
                    :aria-label="nav.title"
                    :title="nav.title"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        class="h-7 w-7 text-white"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2.5"
                            :d="nav.iconPath"
                        />
                    </svg>
                </button>
            </div>
        </transition>

        <!-- Bottom Control Overlay -->
        <transition
            enter-active-class="transition ease-out duration-300"
            enter-from-class="translate-y-full opacity-0"
            enter-to-class="translate-y-0 opacity-100"
            leave-active-class="transition ease-in duration-300"
            leave-from-class="translate-y-0 opacity-100"
            leave-to-class="translate-y-full opacity-0"
        >
            <div
                v-show="showControls && images.length > 0"
                class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex select-none items-center justify-center bg-gradient-to-t from-black/90 via-black/50 to-transparent p-6 text-white"
            >
                <div
                    class="pointer-events-auto flex items-center gap-3 rounded-full border border-white/10 bg-black/40 px-5 py-2 text-sm font-semibold tracking-wider shadow-lg drop-shadow-sm backdrop-blur-md"
                >
                    <span>{{ currentIndex + 1 }} / {{ images.length }}</span>
                </div>
            </div>
        </transition>

        <!-- Autoplay Fullscreen Start Overlay -->
        <div
            v-if="showKioskOverlay"
            @click="enterKioskMode"
            class="fixed inset-0 z-[1000] flex cursor-pointer select-none flex-col items-center justify-center bg-black/95 text-white transition-all duration-500"
        >
            <div class="max-w-sm space-y-4 p-6 text-center">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="mx-auto h-16 w-16 animate-pulse text-primary"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122"
                    />
                </svg>
                <h2 class="text-xl font-bold tracking-tight">
                    Tap to Start Kiosk Mode
                </h2>
                <p class="text-xs opacity-70">
                    This will launch the slideshow in fullscreen.
                </p>
                <button
                    type="button"
                    @click.stop="dismissKioskOverlay"
                    class="btn btn-ghost btn-xs mt-2 text-white/70 hover:text-white"
                >
                    Continue without fullscreen
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { pb } from '@/lib/pocketbase'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useToastStore } from '@/stores/toast'
import { useAutoHideControls } from '@/composables/useAutoHideControls'
import { useFullscreen } from '@/composables/useFullscreen'
import { useSwipe } from '@/composables/useSwipe'
import { useSlideshowVideo } from '@/composables/useSlideshowVideo'

const router = useRouter()
const authStore = useAuthStore()
const settingsStore = useSettingsStore()
const toastStore = useToastStore()

const images = shallowRef([])
const currentIndex = ref(0)
const statusText = ref('Loading slideshow...')
const albumName = ref('')
const emptyMessage = ref(
    'No images loaded. Add an Immich share URL in Settings to start the slideshow.'
)
const isLoading = ref(true)
const autoplayFullscreen = ref(false)
const dismissedKioskPrompt = ref(false)
const showKioskOverlay = computed(
    () =>
        autoplayFullscreen.value &&
        !isFullscreen.value &&
        !dismissedKioskPrompt.value
)

let isUnmounted = false
let slideTimerId = null
let errorRetryTimerId = null
let preloadImg = null
let slideIntervalMs = 7000
let consecutiveImageErrors = 0
const videoRepeatThreshold = ref(5)
const videoRepeatCount = ref(3)

// Currently visible active image/video
const currentImage = computed(() => {
    if (images.value.length === 0) return null
    return images.value[currentIndex.value] || null
})

const { showControls, userInteracted, keepControlsAlive } =
    useAutoHideControls(3500)
const { isFullscreen, toggleFullscreen } = useFullscreen()
const {
    currentVideoRef,
    resetVideoPlayCount,
    cleanupCurrentVideo,
    onVideoCanPlay,
    onVideoEnded,
    onVideoError,
    startVideoWatchdog,
} = useSlideshowVideo({
    currentSlide: currentImage,
    repeatThreshold: videoRepeatThreshold,
    repeatCount: videoRepeatCount,
    userInteracted,
    onAdvance: nextImage,
    onError: () => {
        onMediaError('Unable to play video.')
    },
})

const { onTouchStart, onTouchMove, onTouchEnd } = useSwipe({
    onSwipeLeft: () => {
        consecutiveImageErrors = 0
        nextImage()
    },
    onSwipeRight: () => {
        consecutiveImageErrors = 0
        prevImage()
    },
})

function handleTouchStart(e) {
    onTouchStart(e)
    keepControlsAlive()
}

function handleVideoCanPlay(e) {
    consecutiveImageErrors = 0
    onVideoCanPlay(e)
}

const navButtons = [
    {
        direction: 'prev',
        positionClass: 'left-6',
        slideClass: '-translate-x-8 opacity-0',
        title: 'Previous Slide',
        iconPath: 'M15 19l-7-7 7-7',
        action: () => {
            consecutiveImageErrors = 0
            prevImage()
        },
    },
    {
        direction: 'next',
        positionClass: 'right-6',
        slideClass: 'translate-x-8 opacity-0',
        title: 'Next Slide',
        iconPath: 'M9 5l7 7-7 7',
        action: () => {
            consecutiveImageErrors = 0
            nextImage()
        },
    },
]

// Preload and decode next image in memory for instant cuts
function preloadNext() {
    if (images.value.length <= 1) return
    const nextIdx = (currentIndex.value + 1) % images.value.length
    const nextItem = images.value[nextIdx]
    if (nextItem && nextItem.type !== 'VIDEO' && nextItem.url) {
        if (!preloadImg) {
            preloadImg = new Image()
            preloadImg.referrerPolicy = 'no-referrer'
        }
        preloadImg.src = nextItem.url
        preloadImg.decode?.().catch(() => {})
    }
}

function goToSlide(offset) {
    if (images.value.length === 0) return
    if (images.value.length === 1) {
        const onlySlide = images.value[0]
        if (onlySlide && onlySlide.type === 'VIDEO' && currentVideoRef.value) {
            resetVideoPlayCount()
            currentVideoRef.value.currentTime = 0
            currentVideoRef.value.play().catch(() => {})
        }
        return
    }
    cleanupCurrentVideo()
    currentIndex.value =
        (currentIndex.value + offset + images.value.length) %
        images.value.length
    resetVideoPlayCount()
    resetSlideTimer()
    preloadNext()
}

function nextImage() {
    goToSlide(1)
}

function prevImage() {
    goToSlide(-1)
}

function onImageLoad() {
    consecutiveImageErrors = 0
}

function scheduleErrorRetry() {
    if (!errorRetryTimerId && !isUnmounted) {
        errorRetryTimerId = setTimeout(() => {
            errorRetryTimerId = null
            consecutiveImageErrors = 0
            if (!isUnmounted) {
                loadSlideshowData()
            }
        }, 30000)
    }
}

function onMediaError(singleItemMessage) {
    consecutiveImageErrors++
    if (
        images.value.length > 1 &&
        consecutiveImageErrors < images.value.length
    ) {
        nextImage()
    } else {
        if (slideTimerId) clearTimeout(slideTimerId)
        statusText.value =
            images.value.length === 1
                ? singleItemMessage
                : 'Unable to load media. Retrying...'
        scheduleErrorRetry()
    }
}

function onImageError() {
    onMediaError('Unable to load image. Retrying...')
}

async function enterKioskMode() {
    dismissedKioskPrompt.value = true
    await toggleFullscreen()
}

function dismissKioskOverlay() {
    dismissedKioskPrompt.value = true
}

function resetSlideTimer() {
    if (isUnmounted || showKioskOverlay.value) return
    if (slideTimerId) clearTimeout(slideTimerId)
    if (images.value.length <= 1) return
    const current = images.value[currentIndex.value]
    if (current && current.type === 'VIDEO') return

    slideTimerId = setTimeout(() => {
        nextImage()
    }, slideIntervalMs)
}

watch(showKioskOverlay, (showing) => {
    if (!showing && !isUnmounted) {
        resetSlideTimer()
        preloadNext()
    }
})

function onKeyDown(e) {
    if (e.key === 'ArrowRight' || e.key === 'Right') {
        consecutiveImageErrors = 0
        nextImage()
        keepControlsAlive()
    } else if (e.key === 'ArrowLeft' || e.key === 'Left') {
        consecutiveImageErrors = 0
        prevImage()
        keepControlsAlive()
    }
}

async function loadSlideshowData() {
    if (errorRetryTimerId) {
        clearTimeout(errorRetryTimerId)
        errorRetryTimerId = null
    }
    consecutiveImageErrors = 0
    isLoading.value = true
    try {
        const res = await pb.send('/api/custom/slideshow', { method: 'GET' })
        if (isUnmounted) return
        if (res.settings) {
            settingsStore.setSettings(res.settings)
            slideIntervalMs = (res.settings.slide_interval ?? 7) * 1000
            videoRepeatThreshold.value =
                res.settings.video_repeat_threshold ?? 5
            videoRepeatCount.value = res.settings.video_repeat_count ?? 3
            autoplayFullscreen.value = !!res.settings.autoplay_fullscreen
        }

        // Keep only minimal necessary fields per image to minimize JavaScript heap memory
        images.value = (res.images || []).map((img) => ({
            url: img.url,
            type: img.type || 'IMAGE',
            duration: img.duration || 0,
        }))

        statusText.value = res.statusText || 'Slideshow ready'
        albumName.value = res.albumName || ''
        currentIndex.value = 0
        resetSlideTimer()
        preloadNext()
    } catch (err) {
        if (err?.status === 401) {
            authStore.logout()
            router.replace('/login')
            return
        }
        statusText.value = 'Failed to load slideshow data. Retrying...'
        toastStore.error(err.message || 'Error loading slideshow.')
        scheduleErrorRetry()
    } finally {
        if (!isUnmounted) {
            isLoading.value = false
        }
    }
}

onMounted(() => {
    keepControlsAlive(true, false)
    window.addEventListener('keydown', onKeyDown)
    loadSlideshowData()
    startVideoWatchdog()
})

onUnmounted(() => {
    isUnmounted = true
    window.removeEventListener('keydown', onKeyDown)
    if (slideTimerId) clearTimeout(slideTimerId)
    if (errorRetryTimerId) clearTimeout(errorRetryTimerId)
})
</script>
