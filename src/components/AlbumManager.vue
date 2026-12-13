<template>
    <div class="space-y-4">
        <div
            class="border-[color:var(--color-primary)]/10 flex items-center justify-between border-b pb-2"
        >
            <h2 class="text-base font-bold text-[color:var(--color-accent)]">
                Albums & Sources
            </h2>
            <button
                type="button"
                @click="startAddAlbum"
                class="btn btn-accent btn-xs rounded-lg px-3 font-semibold text-[color:var(--color-background)] hover:opacity-90"
                :disabled="isAddingAlbum || !!editingAlbumId || isSubmitting"
            >
                + Add Album
            </button>
        </div>

        <!-- Empty Warning -->
        <div
            v-if="albums.length === 0 && !isAddingAlbum"
            class="alert alert-warning rounded-lg p-3 text-xs"
        >
            <span>You must add at least one album to display a slideshow.</span>
        </div>

        <!-- ADD ALBUM FORM -->
        <div
            v-if="isAddingAlbum"
            class="border-[color:var(--color-accent)]/40 bg-[color:var(--color-primary)]/5 rounded-xl border p-4"
        >
            <AlbumForm
                :album="newAlbum"
                heading="Add New Album"
                submit-label="Save Album"
                @cancel="cancelAddAlbum"
                @save="saveNewAlbum"
            />
        </div>

        <!-- ALBUMS LIST -->
        <div class="space-y-3">
            <div
                v-for="(album, idx) in albums"
                :key="album.id"
                class="border-[color:var(--color-primary)]/10 bg-[color:var(--color-primary)]/3 hover:border-[color:var(--color-primary)]/20 relative rounded-xl border p-4 transition-all"
                :class="
                    activeAlbumId === album.id
                        ? 'border-[color:var(--color-accent)]/40 bg-[color:var(--color-accent)]/5'
                        : ''
                "
            >
                <!-- VIEW MODE -->
                <div
                    v-if="editingAlbumId !== album.id"
                    class="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center"
                >
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex flex-wrap items-center gap-2">
                            <!-- Reorder buttons -->
                            <div
                                class="mr-1 flex items-center gap-0.5"
                                v-if="albums.length > 1"
                            >
                                <button
                                    type="button"
                                    @click="moveAlbumUp(idx)"
                                    :disabled="
                                        isReordering ||
                                        isSubmitting ||
                                        idx === 0
                                    "
                                    class="btn btn-ghost btn-xs h-5 min-h-0 w-5 p-0 hover:text-[color:var(--color-accent)]"
                                    :class="
                                        idx === 0
                                            ? 'pointer-events-none opacity-25'
                                            : ''
                                    "
                                    title="Move Up"
                                    aria-label="Move album up"
                                >
                                    ▲
                                </button>
                                <button
                                    type="button"
                                    @click="moveAlbumDown(idx)"
                                    :disabled="
                                        isReordering ||
                                        isSubmitting ||
                                        idx === albums.length - 1
                                    "
                                    class="btn btn-ghost btn-xs h-5 min-h-0 w-5 p-0 hover:text-[color:var(--color-accent)]"
                                    :class="
                                        idx === albums.length - 1
                                            ? 'pointer-events-none opacity-25'
                                            : ''
                                    "
                                    title="Move Down"
                                    aria-label="Move album down"
                                >
                                    ▼
                                </button>
                            </div>
                            <span
                                class="text-sm font-bold tracking-tight text-base-content"
                                >{{ album.name }}</span
                            >
                            <span
                                v-if="activeAlbumId === album.id"
                                class="badge badge-accent badge-sm px-2 text-[10px] font-bold text-[color:var(--color-background)]"
                            >
                                Active
                            </span>
                        </div>
                        <div
                            class="w-full space-y-0.5 overflow-hidden text-xs opacity-75"
                        >
                            <div
                                class="flex items-center gap-1.5 overflow-hidden"
                            >
                                <span
                                    class="w-24 flex-shrink-0 text-[9px] font-semibold uppercase opacity-50"
                                    >Immich:</span
                                >
                                <span class="min-w-0 truncate">{{
                                    album.immich_url || 'None'
                                }}</span>
                            </div>
                            <div
                                v-if="
                                    album.fallback_urls &&
                                    album.fallback_urls.length > 0
                                "
                                class="w-full min-w-0 space-y-0.5"
                            >
                                <div
                                    v-for="(url, uIdx) in album.fallback_urls"
                                    :key="uIdx"
                                    class="flex items-center gap-1.5 overflow-hidden"
                                >
                                    <span
                                        class="w-24 flex-shrink-0 text-[9px] font-semibold uppercase opacity-50"
                                    >
                                        {{ getFallbackLabel(url) }}:
                                    </span>
                                    <span
                                        class="min-w-0 truncate text-[11px]"
                                        >{{ url }}</span
                                    >
                                </div>
                            </div>
                        </div>
                    </div>
                    <div
                        class="flex items-center gap-2 self-end md:self-center"
                    >
                        <button
                            v-if="activeAlbumId !== album.id"
                            type="button"
                            @click="setActiveAlbum(album.id)"
                            :disabled="isSubmitting || isReordering"
                            class="btn btn-outline btn-xs"
                        >
                            Set Active
                        </button>
                        <button
                            type="button"
                            @click="startEditAlbum(album)"
                            :disabled="
                                isAddingAlbum ||
                                !!editingAlbumId ||
                                isSubmitting ||
                                isReordering
                            "
                            class="btn btn-ghost btn-xs text-info"
                        >
                            Edit
                        </button>
                        <button
                            type="button"
                            @click="deleteAlbum(album.id)"
                            :disabled="
                                isAddingAlbum ||
                                !!editingAlbumId ||
                                isSubmitting ||
                                isReordering
                            "
                            class="btn btn-ghost btn-xs text-error"
                        >
                            Delete
                        </button>
                    </div>
                </div>

                <!-- EDIT MODE -->
                <AlbumForm
                    v-else
                    :album="editingAlbumData"
                    heading="Edit Album"
                    submit-label="Update Album"
                    @cancel="cancelEditAlbum"
                    @save="saveEditAlbum"
                />
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import AlbumForm from '@/components/AlbumForm.vue'
import { useSettingsStore } from '@/stores/settings'
import { useToastStore } from '@/stores/toast'

const settingsStore = useSettingsStore()
const toastStore = useToastStore()

const albums = computed(() => settingsStore.albums)
const activeAlbumId = computed(() => settingsStore.settings.active_album)

// Add Album State
const isAddingAlbum = ref(false)
const newAlbum = reactive({
    name: '',
    immich_url: '',
    fallback_urls: [],
})

function startAddAlbum() {
    editingAlbumId.value = null
    isAddingAlbum.value = true
    newAlbum.name = ''
    newAlbum.immich_url = ''
    newAlbum.fallback_urls = []
}

function cancelAddAlbum() {
    isAddingAlbum.value = false
}

function getFallbackLabel(url) {
    if (!url) return 'Fallback'
    try {
        const parsed = new URL(
            /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(url) ? url : `https://${url}`
        )
        const host = parsed.hostname.toLowerCase()
        if (
            /(^|\.)amazon\.(com|co\.uk|de|fr|it|es|ca|co\.jp|com\.au|in|nl|se|pl|com\.br|com\.mx|sg|ae|sa|eg|tr|be)$/.test(
                host
            )
        ) {
            return 'Amazon Fallback'
        }
        if (/(^|\.)(photos\.google\.com|photos\.app\.goo\.gl)$/.test(host)) {
            return 'Google Fallback'
        }
    } catch {
        // Fall through to generic label
    }
    return 'Fallback'
}

function buildValidatedAlbumPayload(albumData) {
    if (!albumData.name.trim()) {
        toastStore.warning('Please enter an album name.')
        return null
    }
    const cleanFallbacks = (albumData.fallback_urls || [])
        .map((u) => (u || '').trim())
        .filter(Boolean)
    if (!albumData.immich_url.trim() && cleanFallbacks.length === 0) {
        toastStore.warning(
            'Please provide an Immich URL or at least one Fallback URL.'
        )
        return null
    }
    return {
        name: albumData.name.trim(),
        immich_url: albumData.immich_url.trim(),
        amazon_url:
            cleanFallbacks.find(
                (u) => getFallbackLabel(u) === 'Amazon Fallback'
            ) ||
            cleanFallbacks[0] ||
            '',
        fallback_urls: cleanFallbacks,
    }
}

const isSubmitting = ref(false)

async function runAlbumAction(
    action,
    payload,
    successMessage,
    errorPrefix,
    { refresh = true, onSuccess } = {}
) {
    if (isSubmitting.value || isReordering.value) return
    isSubmitting.value = true
    try {
        await settingsStore.postSettingsAction(action, payload)
        if (onSuccess) onSuccess()
        if (refresh) await settingsStore.fetchSettingsAndAlbums()
        toastStore.success(successMessage)
    } catch (err) {
        toastStore.error(`${errorPrefix}: ${err.message}`)
    } finally {
        isSubmitting.value = false
    }
}

async function saveNewAlbum(albumData) {
    const payload = buildValidatedAlbumPayload(albumData)
    if (!payload) return
    await runAlbumAction(
        'create_album',
        { ...payload, order: albums.value.length },
        'Album created successfully!',
        'Failed to create album',
        {
            onSuccess: () => {
                isAddingAlbum.value = false
            },
        }
    )
}

// Edit Album State
const editingAlbumId = ref(null)
const editingAlbumData = reactive({
    id: '',
    name: '',
    immich_url: '',
    fallback_urls: [],
})

function startEditAlbum(album) {
    isAddingAlbum.value = false
    editingAlbumId.value = album.id
    editingAlbumData.id = album.id
    editingAlbumData.name = album.name
    editingAlbumData.immich_url = album.immich_url || ''
    editingAlbumData.fallback_urls = [...(album.fallback_urls || [])]
}

function cancelEditAlbum() {
    editingAlbumId.value = null
}

async function saveEditAlbum(albumData) {
    const payload = buildValidatedAlbumPayload(albumData)
    if (!payload) return
    await runAlbumAction(
        'update_album',
        { album_id: albumData.id || editingAlbumData.id, ...payload },
        'Album updated successfully!',
        'Failed to update album',
        {
            onSuccess: () => {
                editingAlbumId.value = null
            },
        }
    )
}

async function deleteAlbum(albumId) {
    if (!confirm('Are you sure you want to delete this album?')) return
    await runAlbumAction(
        'delete_album',
        { album_id: albumId },
        'Album deleted.',
        'Failed to delete album'
    )
}

async function setActiveAlbum(albumId) {
    await runAlbumAction(
        'set_active_album',
        { album_id: albumId },
        'Active album changed.',
        'Failed to set active album',
        {
            refresh: false,
            onSuccess: () => settingsStore.setActiveAlbumId(albumId),
        }
    )
}

async function moveAlbumUp(idx) {
    if (idx <= 0) return
    await swapAlbums(idx, idx - 1)
}

async function moveAlbumDown(idx) {
    if (idx >= albums.value.length - 1) return
    await swapAlbums(idx, idx + 1)
}

const isReordering = ref(false)

async function swapAlbums(i, j) {
    if (isReordering.value || isSubmitting.value) return
    isReordering.value = true
    const previousList = [...albums.value]
    const list = [...albums.value]
    const albumA = list[i]
    const albumB = list[j]
    list[i] = albumB
    list[j] = albumA
    settingsStore.setAlbums(list)

    try {
        await settingsStore.postSettingsAction('swap_albums', {
            ordered_ids: list.map((album) => album.id),
        })
        list.forEach((album, idx) => {
            album.order = idx
        })
        toastStore.success('Album order saved.')
    } catch (err) {
        settingsStore.setAlbums(previousList)
        toastStore.error('Failed to reorder albums: ' + err.message)
    } finally {
        isReordering.value = false
    }
}
</script>
