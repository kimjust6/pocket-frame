<template>
    <div class="relative min-h-screen flex flex-col">
        <Header v-if="!route.meta.hideHeader" />
        <main class="relative flex-grow">
            <router-view />
        </main>
        <Toast />
    </div>
</template>

<script setup>
import { onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import Header from '@/components/Header.vue';
import Toast from '@/components/Toast.vue';
import { useSettingsStore } from '@/stores/settings';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const settingsStore = useSettingsStore();
const authStore = useAuthStore();

onMounted(() => {
    settingsStore.initTheme();
});

watch(
    () => authStore.isAuthenticated,
    async (authed) => {
        if (authed) {
            try {
                await settingsStore.fetchSettingsAndAlbums();
            } catch (e) {}
        } else {
            settingsStore.resetSettings();
        }
    },
    { immediate: true }
);
</script>
