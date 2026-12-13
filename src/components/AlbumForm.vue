<template>
    <div class="space-y-4">
        <h3 class="text-sm font-bold text-[color:var(--color-accent)]">
            {{ heading }}
        </h3>
        <div class="space-y-3">
            <div>
                <label
                    :for="`${formId}-name`"
                    class="label py-1 text-xs font-semibold"
                    >Album Name</label
                >
                <input
                    :id="`${formId}-name`"
                    v-model="draft.name"
                    type="text"
                    placeholder="e.g. Summer Vacation"
                    class="input input-sm input-bordered w-full bg-base-100 text-base-content"
                />
            </div>
            <div>
                <label
                    :for="`${formId}-immich`"
                    class="label py-1 text-xs font-semibold"
                    >Immich Share URL</label
                >
                <input
                    :id="`${formId}-immich`"
                    v-model="draft.immich_url"
                    type="text"
                    placeholder="https://immich.example.com/share/..."
                    class="input input-sm input-bordered w-full bg-base-100 text-base-content"
                />
            </div>
            <div class="space-y-2">
                <div class="flex items-center justify-between">
                    <span class="label py-1 text-xs font-semibold"
                        >Fallback URLs (Amazon / Google Photos)</span
                    >
                    <button
                        type="button"
                        @click="addFallbackUrl"
                        class="btn btn-ghost btn-xs text-[color:var(--color-accent)]"
                    >
                        + Add URL
                    </button>
                </div>
                <div
                    v-for="(item, fIdx) in draft.fallbackUrls"
                    :key="item.id"
                    class="flex items-center gap-2"
                >
                    <input
                        v-model="item.url"
                        type="text"
                        :aria-label="`Fallback URL ${fIdx + 1}`"
                        placeholder="https://..."
                        class="input input-xs input-bordered flex-1 bg-base-100 text-base-content"
                    />
                    <button
                        type="button"
                        @click="removeFallbackUrl(fIdx)"
                        :aria-label="`Remove fallback URL ${fIdx + 1}`"
                        class="btn btn-ghost btn-xs text-error"
                    >
                        ✕
                    </button>
                </div>
            </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
            <button
                type="button"
                @click="$emit('cancel')"
                class="btn btn-ghost btn-xs"
            >
                Cancel
            </button>
            <button
                type="button"
                @click="submitForm"
                class="btn btn-accent btn-xs"
            >
                {{ submitLabel }}
            </button>
        </div>
    </div>
</template>

<script setup>
import { reactive, watch, useId } from 'vue'

const props = defineProps({
    album: { type: Object, required: true },
    heading: { type: String, required: true },
    submitLabel: { type: String, required: true },
})

const emit = defineEmits(['save', 'cancel'])
const formId = useId()
let fallbackKeyCounter = 0

function toFallbackItems(urls) {
    return (Array.isArray(urls) ? urls : []).map((url) => ({
        id: ++fallbackKeyCounter,
        url: url || '',
    }))
}

const draft = reactive({
    id: '',
    name: '',
    immich_url: '',
    fallbackUrls: [],
})

watch(
    () => props.album,
    (source) => {
        draft.id = source?.id || ''
        draft.name = source?.name || ''
        draft.immich_url = source?.immich_url || ''
        draft.fallbackUrls = toFallbackItems(source?.fallback_urls)
    },
    { immediate: true, deep: true }
)

function addFallbackUrl() {
    draft.fallbackUrls.push({ id: ++fallbackKeyCounter, url: '' })
}

function removeFallbackUrl(idx) {
    draft.fallbackUrls.splice(idx, 1)
}

function submitForm() {
    emit('save', {
        id: draft.id,
        name: draft.name,
        immich_url: draft.immich_url,
        fallback_urls: draft.fallbackUrls.map((item) => item.url),
    })
}
</script>
