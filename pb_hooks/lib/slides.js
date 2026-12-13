// Slide ordering, shuffling, and response payload formatting

function biasedShuffle(array) {
    const len = array.length
    if (len <= 1) return
    const itemsWithScore = array.map((item, index) => {
        const score = Math.random() + (1 - index / len) * 0.5
        return { item, score }
    })
    itemsWithScore.sort((a, b) => b.score - a.score)
    for (let i = 0; i < len; i++) {
        array[i] = itemsWithScore[i].item
    }
}

function arrangeSlides(rawAssets, settings) {
    if (!rawAssets || rawAssets.length === 0) return []
    const pinCount = settings.latest_pin_count

    if (rawAssets.length <= pinCount) {
        if (!settings.prioritize_videos) return rawAssets
        const videos = rawAssets.filter((x) => x.type === 'VIDEO')
        const photos = rawAssets.filter((x) => x.type !== 'VIDEO')
        return videos.concat(photos)
    }

    const pinned = rawAssets.slice(0, pinCount)
    const rest = rawAssets.slice(pinCount)

    if (settings.prioritize_videos) {
        const restVideos = rest.filter((x) => x.type === 'VIDEO')
        const restPhotos = rest.filter((x) => x.type !== 'VIDEO')
        if (settings.randomize) {
            biasedShuffle(restVideos)
            biasedShuffle(restPhotos)
        }
        return pinned.concat(restVideos.concat(restPhotos))
    }

    if (settings.randomize) {
        biasedShuffle(rest)
        return pinned.concat(rest)
    }

    return rawAssets
}

function formatSlideAssets(images, shareInfo) {
    if (!images || images.length === 0) return []
    const origin = shareInfo ? shareInfo.origin : ''
    const shareKey = shareInfo ? encodeURIComponent(shareInfo.shareKey) : ''
    const atQuery =
        shareInfo && shareInfo.atToken
            ? `&at=${encodeURIComponent(shareInfo.atToken)}`
            : ''

    return images.map((img) => {
        if (shareInfo && typeof img.id === 'string' && img.id) {
            const encodedId = encodeURIComponent(img.id)
            const url =
                img.type === 'VIDEO'
                    ? `${origin}/api/assets/${encodedId}/video/playback?key=${shareKey}${atQuery}`
                    : `${origin}/api/assets/${encodedId}/thumbnail?key=${shareKey}&size=preview${atQuery}`
            return {
                url,
                type: img.type,
                duration: img.duration || 0,
            }
        }
        return {
            url: img.url,
            type: img.type || 'IMAGE',
            duration: img.duration || 0,
        }
    })
}

module.exports = {
    biasedShuffle,
    arrangeSlides,
    formatSlideAssets,
}
