<template>
    <AuthLayout
        eyebrow="Sign in"
        title="Welcome back"
        subtitle="Sign in to manage your photo frame."
        google-label="Continue with Google"
        :is-google-loading="isGoogleLoading"
        :is-disabled="isAnyLoading"
        alt-route="/register"
        alt-label="Create account →"
        legal-text="By signing in, you agree to our Terms of Service and Privacy Policy."
        @google-auth="handleGoogleAuth"
    >
        <form @submit.prevent="handleEmailLogin" class="space-y-4">
            <AuthCredentialsFields
                v-model:email="email"
                v-model:password="password"
                password-autocomplete="current-password"
            />
            <button
                type="submit"
                :disabled="isAnyLoading"
                class="btn btn-primary btn-sm mt-2 w-full rounded-lg font-bold text-primary-content"
            >
                <span
                    v-if="isLoading"
                    class="loading loading-spinner loading-xs"
                ></span>
                Sign in with Password
            </button>
        </form>
    </AuthLayout>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AuthCredentialsFields from '@/components/AuthCredentialsFields.vue'
import AuthLayout from '@/components/AuthLayout.vue'
import { useAuthActions } from '@/composables/useAuthActions'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const toastStore = useToastStore()
const {
    isLoading,
    isGoogleLoading,
    isAnyLoading,
    handleGoogleAuth,
    runEmailAuth,
} = useAuthActions()

const email = ref('')
const password = ref('')

async function handleEmailLogin() {
    const ok = await runEmailAuth(
        () => authStore.login(email.value, password.value),
        'Invalid email or password.'
    )
    if (!ok) return
    toastStore.success('Signed in successfully!')
    const redirectTarget =
        typeof route.query.redirect === 'string' &&
        route.query.redirect.startsWith('/') &&
        !route.query.redirect.startsWith('//')
            ? route.query.redirect
            : '/'
    router.push(redirectTarget)
}
</script>
