<template>
    <div class="space-y-4">
        <div class="flex justify-between items-center border-b border-[color:var(--color-primary)]/10 pb-2">
            <h2 class="text-base font-bold text-[color:var(--color-accent)]">
                Albums & Sources
            </h2>
            <button
                type="button"
                @click="startAddAlbum"
                class="btn btn-accent btn-xs rounded-lg px-3 font-semibold text-[color:var(--color-background)] hover:opacity-90"
                :disabled="isAddingAlbum || !!editingAlbumId"
            >
                + Add Album
            </button>
        </div>

        <!-- Empty Warning -->
        <div v-if="albums.length === 0 && !isAddingAlbum" class="alert alert-warning text-xs rounded-lg p-3">
            <span>You must add at least one album to display a slideshow.</span>
        </div>

        <!-- ADD ALBUM FORM -->
        <div v-if="isAddingAlbum" class="border border-[color:var(--color-accent)]/40 bg-[color:var(--color-primary)]/5 rounded-xl p-4">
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
                class="border-[color:var(--color-primary)]/10 bg-[color:var(--color-primary)]/3 rounded-xl border p-4 transition-all relative hover:border-[color:var(--color-primary)]/20"
                :class="activeAlbumId === album.id ? 'border-[color:var(--color-accent)]/40 bg-[color:var(--color-accent)]/5' : ''"
            >
                <!-- VIEW MODE -->
                <div v-if="editingAlbumId !== album.id" class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div class="space-y-1.5 flex-1 min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <!-- Reorder buttons -->
                            <div class="flex items-center gap-0.5 mr-1" v-if="albums.length > 1">
                                <button
                                    type="button"
                                    @click="moveAlbumUp(idx)"
                                    :disabled="isReordering || idx === 0"
                                    class="btn btn-ghost btn-xs p-0 w-5 h-5 min-h-0 hover:text-[color:var(--color-accent)]"
                                    :class="idx === 0 ? 'opacity-25 pointer-events-none' : ''"
                                    title="Move Up"
                                >
                                    ▲
                                </button>
                                <button
                                    type="button"
                                    @click="moveAlbumDown(idx)"
                                    :disabled="isReordering || idx === albums.length - 1"
                                    class="btn btn-ghost btn-xs p-0 w-5 h-5 min-h-0 hover:text-[color:var(--color-accent)]"
                                    :class="idx === albums.length - 1 ? 'opacity-25 pointer-events-none' : ''"
                                    title="Move Down"
                                >
                                    ▼
                                </button>
                            </div>
                            <span class="text-sm font-bold text-base-content tracking-tight">{{ album.name }}</span>
                            <span
                                v-if="activeAlbumId === album.id"
                                class="badge badge-accent badge-sm font-bold px-2 text-[10px] text-[color:var(--color-background)]"
                            >
                                Active
                            </span>
                        </div>
                        <div class="space-y-0.5 text-xs opacity-75 w-full overflow-hidden">
                            <div class="flex items-center gap-1.5 overflow-hidden">
                                <span class="font-semibold uppercase text-[9px] opacity-50 flex-shrink-0 w-24">Immich:</span>
                                <span class="truncate min-w-0">{{ album.immich_url || 'None' }}</span>
                            </div>
                            <div v-if="album.fallback_urls && album.fallback_urls.length > 0" class="space-y-0.5 min-w-0 w-full">
                                <div v-for="(url, uIdx) in album.fallback_urls" :key="uIdx" class="flex items-center gap-1.5 overflow-hidden">
                                    <span class="font-semibold uppercase text-[9px] opacity-50 flex-shrink-0 w-24">
                                        {{ getFallbackLabel(url) }}:
                                    </span>
                                    <span class="truncate min-w-0 text-[11px]">{{ url }}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 self-end md:self-center">
                        <button
                            v-if="activeAlbumId !== album.id"
                            type="button"
                            @click="setActiveAlbum(album.id)"
                            class="btn btn-outline btn-xs"
                        >
                            Set Active
                        </button>
                        <button
                            type="button"
                            @click="startEditAlbum(album)"
                            :disabled="isAddingAlbum || !!editingAlbumId"
                            class="btn btn-ghost btn-xs text-info"
                        >
                            Edit
                        </button>
                        <button
                            type="button"
                            @click="deleteAlbum(album.id)"
                            :disabled="isAddingAlbum || !!editingAlbumId"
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
import { ref, reactive, computed } from 'vue';
import AlbumForm from '@/components/AlbumForm.vue';
import { useSettingsStore } from '@/stores/settings';
import { useToastStore } from '@/stores/toast';

const settingsStore = useSettingsStore();
const toastStore = useToastStore();

const albums = computed(() => settingsStore.albums);
const activeAlbumId = computed(() => settingsStore.settings.active_album);

// Add Album State
const isAddingAlbum = ref(false);
const newAlbum = reactive({
    name: '',
    immich_url: '',
    fallback_urls: []
});

function startAddAlbum() {
    editingAlbumId.value = null;
    isAddingAlbum.value = true;
    newAlbum.name = '';
    newAlbum.immich_url = '';
    newAlbum.fallback_urls = [];
}

function cancelAddAlbum() {
    isAddingAlbum.value = false;
}

function getFallbackLabel(url) {
    if (!url) return 'Fallback';
    if (url.includes('amazon') || url.includes('/photos/share/')) return 'Amazon Fallback';
    if (url.includes('google') || url.includes('goo.gl')) return 'Google Fallback';
    return 'Fallback';
}

function buildValidatedAlbumPayload(albumData) {
    if (!albumData.name.trim()) {
        toastStore.warning('Please enter an album name.');
        return null;
    }
    const cleanFallbacks = (albumData.fallback_urls || []).map(u => (u || '').trim()).filter(Boolean);
    if (!albumData.immich_url.trim() && cleanFallbacks.length === 0) {
        toastStore.warning('Please provide an Immich URL or at least one Fallback URL.');
        return null;
    }
    return {
        name: albumData.name.trim(),
        immich_url: albumData.immich_url.trim(),
        amazon_url: cleanFallbacks.find(u => u.includes('amazon')) || cleanFallbacks[0] || '',
        fallback_urls: cleanFallbacks,
    };
}

async function saveNewAlbum() {
    const payload = buildValidatedAlbumPayload(newAlbum);
    if (!payload) return;

    try {
        await settingsStore.postSettingsAction('create_album', {
            ...payload,
            order: albums.value.length
        });

        isAddingAlbum.value = false;
        await settingsStore.fetchSettingsAndAlbums();
        toastStore.success('Album created successfully!');
    } catch (err) {
        toastStore.error('Failed to create album: ' + err.message);
    }
}

// Edit Album State
const editingAlbumId = ref(null);
const editingAlbumData = reactive({
    id: '',
    name: '',
    immich_url: '',
    fallback_urls: []
});

function startEditAlbum(album) {
    isAddingAlbum.value = false;
    editingAlbumId.value = album.id;
    editingAlbumData.id = album.id;
    editingAlbumData.name = album.name;
    editingAlbumData.immich_url = album.immich_url || '';
    editingAlbumData.fallback_urls = [...(album.fallback_urls || [])];
}

function cancelEditAlbum() {
    editingAlbumId.value = null;
}

async function saveEditAlbum() {
    const payload = buildValidatedAlbumPayload(editingAlbumData);
    if (!payload) return;

    try {
        await settingsStore.postSettingsAction('update_album', {
            album_id: editingAlbumData.id,
            ...payload
        });

        editingAlbumId.value = null;
        await settingsStore.fetchSettingsAndAlbums();
        toastStore.success('Album updated successfully!');
    } catch (err) {
        toastStore.error('Failed to update album: ' + err.message);
    }
}

async function deleteAlbum(albumId) {
    if (!confirm('Are you sure you want to delete this album?')) return;
    try {
        await settingsStore.postSettingsAction('delete_album', { album_id: albumId });
        await settingsStore.fetchSettingsAndAlbums();
        toastStore.success('Album deleted.');
    } catch (err) {
        toastStore.error('Failed to delete album: ' + err.message);
    }
}

async function setActiveAlbum(albumId) {
    try {
        await settingsStore.postSettingsAction('set_active_album', { album_id: albumId });
        settingsStore.setActiveAlbumId(albumId);
        toastStore.success('Active album changed.');
    } catch (err) {
        toastStore.error('Failed to set active album: ' + err.message);
    }
}

async function moveAlbumUp(idx) {
    if (idx <= 0) return;
    await swapAlbums(idx, idx - 1);
}

async function moveAlbumDown(idx) {
    if (idx >= albums.value.length - 1) return;
    await swapAlbums(idx, idx + 1);
}

const isReordering = ref(false);

async function swapAlbums(i, j) {
    if (isReordering.value) return;
    isReordering.value = true;
    const previousList = [...albums.value];
    const list = [...albums.value];
    const albumA = list[i];
    const albumB = list[j];
    list[i] = albumB;
    list[j] = albumA;
    settingsStore.setAlbums(list);

    try {
        await settingsStore.postSettingsAction('swap_albums', {
            albumA_id: albumA.id,
            albumA_order: j,
            albumB_id: albumB.id,
            albumB_order: i,
            ordered_ids: list.map(album => album.id)
        });
        list.forEach((album, idx) => {
            album.order = idx;
        });
        toastStore.success('Album order saved.');
    } catch (err) {
        settingsStore.setAlbums(previousList);
        toastStore.error('Failed to reorder albums: ' + err.message);
    } finally {
        isReordering.value = false;
    }
}
</script>
