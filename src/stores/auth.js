import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { pb, getFileUrl } from '@/lib/pocketbase'

export const useAuthStore = defineStore('auth', () => {
    const user = ref(pb.authStore.model)
    const token = ref(pb.authStore.token)

    const isAuthenticated = computed(() => {
        return pb.authStore.isValid && !!user.value
    })

    const userInitial = computed(() => {
        const email = user.value?.email || 'U'
        return email.charAt(0).toUpperCase()
    })

    const avatarUrl = computed(() => {
        if (!user.value?.avatar) return ''
        return getFileUrl(user.value, user.value.avatar)
    })

    pb.authStore.onChange((newToken, newModel) => {
        token.value = newToken
        user.value = newModel
    })

    async function refreshAuth() {
        if (pb.authStore.isValid) {
            try {
                const refreshed = await pb.collection('users').authRefresh()
                user.value = refreshed.record
                token.value = refreshed.token
            } catch (err) {
                if (err?.status === 401 || err?.status === 403) {
                    logout()
                }
            }
        }
    }

    async function login(email, password) {
        if (pb.authStore.token) {
            pb.authStore.clear()
        }
        const authData = await pb
            .collection('users')
            .authWithPassword(email, password)
        user.value = authData.record
        token.value = authData.token
        return authData
    }

    async function register(email, password) {
        if (pb.authStore.token) {
            pb.authStore.clear()
        }
        await pb.collection('users').create({
            email,
            password,
            passwordConfirm: password,
        })
        return await login(email, password)
    }

    async function startGoogleOAuth() {
        if (pb.authStore.token) {
            pb.authStore.clear()
        }
        const methods = await pb.collection('users').listAuthMethods()
        const providers = methods?.oauth2?.providers || []
        const provider = providers.find((p) => p.name === 'google')
        if (!provider) {
            throw new Error('Google OAuth provider is not configured.')
        }

        const canonicalOrigin =
            import.meta.env.VITE_PUBLIC_ORIGIN || window.location.origin
        const redirectURL = `${canonicalOrigin}/auth/oauth/redirect`
        const authUrl = provider.authURL + encodeURIComponent(redirectURL)

        localStorage.setItem(
            'pp_oauth_state',
            JSON.stringify({
                name: provider.name,
                state: provider.state,
                codeVerifier: provider.codeVerifier,
                redirectURL,
            })
        )

        window.location.assign(authUrl)
    }

    async function completeOAuth(state, code) {
        let stored = null
        try {
            stored = JSON.parse(
                localStorage.getItem('pp_oauth_state') || 'null'
            )
        } catch {
            stored = null
        }
        if (!stored) throw new Error('Missing stored OAuth session state.')
        if (stored.state !== state) {
            localStorage.removeItem('pp_oauth_state')
            throw new Error('OAuth state mismatch. Please try again.')
        }

        try {
            if (pb.authStore.token) {
                pb.authStore.clear()
            }
            const authData = await pb
                .collection('users')
                .authWithOAuth2Code(
                    stored.name,
                    code,
                    stored.codeVerifier,
                    stored.redirectURL,
                    { emailVisibility: false }
                )

            user.value = authData.record
            token.value = authData.token
            return authData
        } finally {
            localStorage.removeItem('pp_oauth_state')
        }
    }

    function updateUserRecord(record) {
        if (!record) return
        pb.authStore.save(pb.authStore.token, record)
        user.value = record
    }

    function logout() {
        pb.authStore.clear()
        user.value = null
        token.value = ''
        if (
            typeof navigator !== 'undefined' &&
            'serviceWorker' in navigator &&
            navigator.serviceWorker.controller
        ) {
            navigator.serviceWorker.controller.postMessage({
                type: 'CLEAR_USER_CACHES',
            })
        }
        if (typeof caches !== 'undefined') {
            Promise.all([
                caches.delete('pocket-frame-image-cache-v1'),
                caches.delete('pocket-frame-image-meta-v1'),
                caches.delete('pocket-frame-settings-cache'),
            ]).catch(() => {})
        }
    }

    return {
        user,
        token,
        isAuthenticated,
        userInitial,
        avatarUrl,
        refreshAuth,
        login,
        register,
        startGoogleOAuth,
        completeOAuth,
        updateUserRecord,
        logout,
    }
})
