<template>
    <div class="space-y-4">
        <h3 class="text-sm font-bold text-[color:var(--color-accent)]">{{ heading }}</h3>
        <div class="space-y-3">
            <div>
                <label class="label text-xs font-semibold py-1">Album Name</label>
                <input
                    v-model="album.name"
                    type="text"
                    placeholder="e.g. Summer Vacation"
                    class="input input-bordered input-sm w-full bg-base-100 text-base-content"
                />
            </div>
            <div>
                <label class="label text-xs font-semibold py-1">Immich Share URL</label>
                <input
                    v-model="album.immich_url"
                    type="text"
                    placeholder="https://immich.example.com/share/..."
                    class="input input-bordered input-sm w-full bg-base-100 text-base-content"
                />
            </div>
            <div class="space-y-2">
                <div class="flex justify-between items-center">
                    <label class="label text-xs font-semibold py-1">Fallback URLs (Amazon / Google Photos)</label>
                    <button
                        type="button"
                        @click="addFallbackUrl"
                        class="btn btn-ghost btn-xs text-[color:var(--color-accent)]"
                    >
                        + Add URL
                    </button>
                </div>
                <div v-for="(_, fIdx) in album.fallback_urls" :key="fIdx" class="flex items-center gap-2">
                    <input
                        v-model="album.fallback_urls[fIdx]"
                        type="text"
                        placeholder="https://..."
                        class="input input-bordered input-xs flex-1 bg-base-100 text-base-content"
                    />
                    <button
                        type="button"
                        @click="removeFallbackUrl(fIdx)"
                        class="btn btn-ghost btn-xs text-error"
                    >
                        ✕
                    </button>
                </div>
            </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
            <button type="button" @click="$emit('cancel')" class="btn btn-ghost btn-xs">Cancel</button>
            <button type="button" @click="$emit('save')" class="btn btn-accent btn-xs">{{ submitLabel }}</button>
        </div>
    </div>
</template>

<script setup>
const props = defineProps({
    album: { type: Object, required: true },
    heading: { type: String, required: true },
    submitLabel: { type: String, required: true },
});

defineEmits(['save', 'cancel']);

function addFallbackUrl() {
    if (!props.album.fallback_urls) props.album.fallback_urls = [];
    props.album.fallback_urls.push('');
}

function removeFallbackUrl(idx) {
    props.album.fallback_urls.splice(idx, 1);
}
</script>
