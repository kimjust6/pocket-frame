<template>
    <div class="relative flex min-h-screen flex-col">
        <Header v-if="!route.meta.hideHeader" />
        <main class="relative flex-grow">
            <router-view />
        </main>
        <Toast />
    </div>
</template>

<script setup>
import { onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Header from '@/components/Header.vue'
import Toast from '@/components/Toast.vue'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

const route = useRoute()
const router = useRouter()
const settingsStore = useSettingsStore()
const authStore = useAuthStore()
const toastStore = useToastStore()

onMounted(() => {
    settingsStore.initTheme()
})

watch(
    () => authStore.isAuthenticated,
    async (authed) => {
        if (authed) {
            // SlideshowView loads settings from /api/custom/slideshow and SettingsView fetches albums on mount
            if (
                !route.meta?.requiresAuth ||
                route.name === 'slideshow' ||
                route.path === '/'
            ) {
                return
            }
            try {
                await settingsStore.fetchSettingsAndAlbums()
            } catch (e) {
                if (e?.status === 401) {
                    authStore.logout()
                    router.replace('/login')
                } else {
                    console.error('[App] Failed to load settings:', e)
                    toastStore.error(e?.message || 'Failed to load settings.')
                }
            }
        } else {
            settingsStore.resetSettings()
        }
    },
    { immediate: true }
)
</script>
