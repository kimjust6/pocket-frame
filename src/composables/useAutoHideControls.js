import { ref, onUnmounted } from 'vue'

/**
 * Manages auto-hiding overlay controls after a period of user inactivity.
 * @param {number} hideDelayMs - Milliseconds of inactivity before hiding controls.
 */
export function useAutoHideControls(hideDelayMs = 3500) {
    const showControls = ref(true)
    const userInteracted = ref(false)
    let controlsTimeout = null

    function clearHideTimer() {
        if (controlsTimeout) {
            clearTimeout(controlsTimeout)
            controlsTimeout = null
        }
    }

    function keepControlsAlive(autoHide = true, fromUser = true) {
        if (fromUser) {
            userInteracted.value = true
        }
        showControls.value = true
        clearHideTimer()
        if (autoHide) {
            controlsTimeout = setTimeout(() => {
                showControls.value = false
            }, hideDelayMs)
        }
    }

    onUnmounted(clearHideTimer)

    return {
        showControls,
        userInteracted,
        keepControlsAlive,
    }
}
