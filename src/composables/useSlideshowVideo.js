import { ref, onUnmounted } from 'vue'

/**
 * Manages slideshow video playback, short-video looping, decoder cleanup, and stall watchdog.
 * @param {Object} options
 * @param {import('vue').Ref|import('vue').ComputedRef} options.currentSlide
 * @param {import('vue').Ref<number>} options.repeatThreshold
 * @param {import('vue').Ref<number>} options.repeatCount
 * @param {import('vue').Ref<boolean>} [options.userInteracted] - Whether the user has interacted (enables unmuting).
 * @param {Function} options.onAdvance - Called when video finishes all repeats or stalls.
 * @param {Function} [options.onError] - Called when video playback fails.
 */
export function useSlideshowVideo({
    currentSlide,
    repeatThreshold,
    repeatCount,
    userInteracted,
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
    let lastWatchdogTime = -1
    let stalledWatchdogTicks = 0

    function resetVideoPlayCount() {
        currentVideoPlayCount = 0
        hasStartedPlayback = false
        isRewinding = false
        hasAdvanced = false
        lastWatchdogTime = -1
        stalledWatchdogTicks = 0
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
        const v = e?.target || currentVideoRef.value
        if (!v) return
        hasStartedPlayback = true
        v.muted = true
        if (videoPlayTimeoutId) clearTimeout(videoPlayTimeoutId)
        videoPlayTimeoutId = setTimeout(() => {
            videoPlayTimeoutId = null
            if (currentVideoRef.value !== v) return
            v.play()
                .then(() => {
                    if (currentVideoRef.value !== v) return
                    if (userInteracted?.value) {
                        v.muted = false
                        // If unmuting without valid user gesture caused the browser to pause, fall back to muted playback
                        if (v.paused) {
                            v.muted = true
                            v.play().catch(() => {
                                advanceOnce()
                            })
                        }
                    }
                })
                .catch(() => {
                    advanceOnce()
                })
        }, 150)
    }

    function onVideoEnded(e) {
        const v = e?.target || currentVideoRef.value
        if (!v) {
            advanceOnce()
            return
        }
        const dur = v.duration || 0
        currentVideoPlayCount++

        if (
            Number.isFinite(dur) &&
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
                if (!v) return

                if (v.duration && (v.currentTime >= v.duration || v.ended)) {
                    const dur = v.duration || 0
                    if (
                        Number.isFinite(dur) &&
                        dur <= repeatThreshold.value &&
                        currentVideoPlayCount + 1 < repeatCount.value
                    ) {
                        onVideoEnded({ target: v })
                    } else {
                        advanceOnce()
                    }
                    return
                }

                // Detect stalled or policy-paused playback (e.g. missing metadata or network stall)
                if (v.currentTime === lastWatchdogTime) {
                    stalledWatchdogTicks++
                    if (stalledWatchdogTicks >= 5) {
                        stalledWatchdogTicks = 0
                        advanceOnce()
                    }
                } else {
                    lastWatchdogTime = v.currentTime
                    stalledWatchdogTicks = 0
                }
            } else {
                lastWatchdogTime = -1
                stalledWatchdogTicks = 0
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
