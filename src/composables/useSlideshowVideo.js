import { ref, onUnmounted } from 'vue'

/**
 * Manages slideshow video playback, short-video looping, decoder cleanup, and stall watchdog.
 * @param {Object} options
 * @param {import('vue').Ref|import('vue').ComputedRef} options.currentSlide
 * @param {import('vue').Ref<number>} options.repeatThreshold
 * @param {import('vue').Ref<number>} options.repeatCount
 * @param {Function} options.onAdvance - Called when video finishes all repeats or stalls.
 */
export function useSlideshowVideo({
    currentSlide,
    repeatThreshold,
    repeatCount,
    onAdvance,
    onError,
}) {
    const currentVideoRef = ref(null)
    let videoPlayTimeoutId = null
    let watchdogIntervalId = null
    let currentVideoPlayCount = 0
    let hasStartedPlayback = false
    let isRewinding = false
    let hasAdvanced = false

    function resetVideoPlayCount() {
        currentVideoPlayCount = 0
        hasStartedPlayback = false
        isRewinding = false
        hasAdvanced = false
    }

    function cleanupCurrentVideo() {
        if (videoPlayTimeoutId) {
            clearTimeout(videoPlayTimeoutId)
            videoPlayTimeoutId = null
        }
        hasStartedPlayback = false
        isRewinding = false
        hasAdvanced = false
        const v = currentVideoRef.value
        if (v) {
            try {
                v.pause()
                v.removeAttribute('src')
                v.load() // Releases hardware video decoder buffer immediately
            } catch (e) {}
        }
    }

    function advanceOnce() {
        if (hasAdvanced) return
        hasAdvanced = true
        onAdvance()
    }

    function onVideoCanPlay(e) {
        if (hasStartedPlayback) return
        hasStartedPlayback = true
        const v = e.target
        v.muted = true
        if (videoPlayTimeoutId) clearTimeout(videoPlayTimeoutId)
        videoPlayTimeoutId = setTimeout(() => {
            videoPlayTimeoutId = null
            if (currentVideoRef.value !== v) return
            v.play()
                .then(() => {
                    v.muted = false
                    // If unmuting without user gesture caused the browser to pause, fall back to muted playback
                    if (v.paused) {
                        v.muted = true
                        v.play().catch(() => {
                            advanceOnce()
                        })
                    }
                })
                .catch(() => {
                    advanceOnce()
                })
        }, 150)
    }

    function onVideoEnded(e) {
        const v = e.target
        const dur = v.duration || 0
        currentVideoPlayCount++

        if (
            dur <= repeatThreshold.value &&
            currentVideoPlayCount < repeatCount.value
        ) {
            isRewinding = true
            v.currentTime = 0
            v.play()
                .then(() => {
                    isRewinding = false
                })
                .catch(() => {
                    isRewinding = false
                    advanceOnce()
                })
        } else {
            advanceOnce()
        }
    }

    function onVideoError() {
        if (hasAdvanced) return
        hasAdvanced = true
        if (typeof onError === 'function') {
            onError()
        } else {
            onAdvance()
        }
    }

    function startVideoWatchdog() {
        if (watchdogIntervalId) clearInterval(watchdogIntervalId)
        watchdogIntervalId = setInterval(() => {
            if (isRewinding || hasAdvanced) return
            const current = currentSlide.value
            if (current && current.type === 'VIDEO') {
                const v = currentVideoRef.value
                if (
                    v &&
                    v.duration &&
                    (v.currentTime >= v.duration || v.ended)
                ) {
                    const dur = v.duration || 0
                    if (
                        dur <= repeatThreshold.value &&
                        currentVideoPlayCount + 1 < repeatCount.value
                    ) {
                        onVideoEnded({ target: v })
                    } else {
                        advanceOnce()
                    }
                }
            }
        }, 2000)
    }

    onUnmounted(() => {
        cleanupCurrentVideo()
        if (watchdogIntervalId) {
            clearInterval(watchdogIntervalId)
            watchdogIntervalId = null
        }
    })

    return {
        currentVideoRef,
        resetVideoPlayCount,
        cleanupCurrentVideo,
        onVideoCanPlay,
        onVideoEnded,
        onVideoError,
        startVideoWatchdog,
    }
}
