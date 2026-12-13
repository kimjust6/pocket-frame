import { ref, onMounted, onUnmounted } from 'vue';

/**
 * Manages browser fullscreen state and toggle actions for the document root.
 */
export function useFullscreen() {
    const isFullscreen = ref(false);

    function onFullscreenChange() {
        isFullscreen.value = !!document.fullscreenElement;
    }

    async function toggleFullscreen() {
        if (!document.fullscreenElement) {
            if (!document.documentElement.requestFullscreen) {
                return false;
            }
            try {
                await document.documentElement.requestFullscreen();
                return true;
            } catch {
                return false;
            }
        } else if (document.exitFullscreen) {
            try {
                await document.exitFullscreen();
                return true;
            } catch {
                return false;
            }
        }
        return false;
    }

    onMounted(() => {
        document.addEventListener('fullscreenchange', onFullscreenChange);
    });

    onUnmounted(() => {
        document.removeEventListener('fullscreenchange', onFullscreenChange);
    });

    return {
        isFullscreen,
        toggleFullscreen,
    };
}
