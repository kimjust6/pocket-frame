/**
 * Horizontal touch swipe gesture handler.
 * @param {Object} options
 * @param {number} [options.threshold=50] - Minimum horizontal pixels to trigger a swipe.
 * @param {Function} [options.onSwipeLeft] - Callback when user swipes left.
 * @param {Function} [options.onSwipeRight] - Callback when user swipes right.
 */
export function useSwipe({ threshold = 50, onSwipeLeft, onSwipeRight } = {}) {
    let swipeOffset = 0;
    let isDragging = false;
    let touchStartX = 0;
    let touchStartY = 0;

    function onTouchStart(e) {
        if (!e.touches || !e.touches[0]) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        isDragging = true;
        swipeOffset = 0;
    }

    function onTouchMove(e) {
        if (!isDragging || !e.touches || !e.touches[0]) return;
        const deltaX = e.touches[0].clientX - touchStartX;
        const deltaY = e.touches[0].clientY - touchStartY;
        if (Math.abs(deltaX) > Math.abs(deltaY)) {
            swipeOffset = deltaX;
        }
    }

    function onTouchEnd() {
        if (!isDragging) return;
        isDragging = false;

        if (swipeOffset < -threshold) {
            onSwipeLeft?.();
        } else if (swipeOffset > threshold) {
            onSwipeRight?.();
        }
        swipeOffset = 0;
    }

    return {
        onTouchStart,
        onTouchMove,
        onTouchEnd,
    };
}
