import { computed, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

/**
 * Shared loading state and error-handled auth actions for Login & Register views.
 */
export function useAuthActions() {
    const authStore = useAuthStore()
    const toastStore = useToastStore()

    const isLoading = ref(false)
    const isGoogleLoading = ref(false)
    const isAnyLoading = computed(
        () => isLoading.value || isGoogleLoading.value
    )

    async function handleGoogleAuth() {
        if (isAnyLoading.value) return
        isGoogleLoading.value = true
        try {
            await authStore.startGoogleOAuth()
        } catch (err) {
            toastStore.error(
                err.message || 'Google OAuth failed to initialize.'
            )
            isGoogleLoading.value = false
        }
    }

    async function runEmailAuth(action, fallbackErrorMessage) {
        if (isAnyLoading.value) return false
        isLoading.value = true
        try {
            await action()
            return true
        } catch (err) {
            toastStore.error(err.message || fallbackErrorMessage)
            return false
        } finally {
            isLoading.value = false
        }
    }

    return {
        isLoading,
        isGoogleLoading,
        isAnyLoading,
        handleGoogleAuth,
        runEmailAuth,
    }
}
