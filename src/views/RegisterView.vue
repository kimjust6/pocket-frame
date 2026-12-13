<template>
    <AuthLayout
        eyebrow="Sign up"
        title="Create account"
        subtitle="Join us to manage your photo frame."
        google-label="Sign up with Google"
        :is-google-loading="isGoogleLoading"
        :is-disabled="isAnyLoading"
        alt-route="/login"
        alt-label="Already have an account? Sign in →"
        legal-text="By signing up, you agree to our Terms of Service and Privacy Policy."
        @google-auth="handleGoogleAuth"
    >
        <form @submit.prevent="handleEmailRegister" class="space-y-4">
            <AuthCredentialsFields
                v-model:email="email"
                v-model:password="password"
                password-autocomplete="new-password"
                :password-minlength="8"
                password-placeholder="At least 8 characters"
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
                Create Account
            </button>
        </form>
    </AuthLayout>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import AuthCredentialsFields from '@/components/AuthCredentialsFields.vue'
import AuthLayout from '@/components/AuthLayout.vue'
import { useAuthActions } from '@/composables/useAuthActions'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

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

async function handleEmailRegister() {
    const ok = await runEmailAuth(
        () => authStore.register(email.value, password.value),
        'Failed to create account.'
    )
    if (!ok) return
    toastStore.success('Account created and signed in!')
    router.push('/')
}
</script>
