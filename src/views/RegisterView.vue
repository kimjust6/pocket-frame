<template>
    <AuthLayout
        eyebrow="Sign up"
        title="Create account"
        subtitle="Join us to manage your photo frame."
        google-label="Sign up with Google"
        :is-google-loading="isGoogleLoading"
        alt-route="/login"
        alt-label="Already have an account? Sign in →"
        legal-text="By signing up, you agree to our Terms of Service and Privacy Policy."
        @google-auth="handleGoogleSignup"
    >
        <form @submit.prevent="handleEmailRegister" class="space-y-4">
            <div class="space-y-1">
                <label class="label-text text-xs font-semibold text-base-content/70">Email Address</label>
                <input
                    v-model="email"
                    type="email"
                    autocomplete="email"
                    required
                    placeholder="you@example.com"
                    class="input input-bordered input-sm w-full bg-base-100 text-base-content rounded-lg"
                />
            </div>
            <div class="space-y-1">
                <label class="label-text text-xs font-semibold text-base-content/70">Password</label>
                <input
                    v-model="password"
                    type="password"
                    autocomplete="new-password"
                    required
                    minlength="8"
                    placeholder="At least 8 characters"
                    class="input input-bordered input-sm w-full bg-base-100 text-base-content rounded-lg"
                />
            </div>
            <button
                type="submit"
                :disabled="isLoading"
                class="btn btn-primary btn-sm w-full rounded-lg font-bold text-primary-content mt-2"
            >
                <span v-if="isLoading" class="loading loading-spinner loading-xs"></span>
                Create Account
            </button>
        </form>
    </AuthLayout>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import AuthLayout from '@/components/AuthLayout.vue';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

const router = useRouter();
const authStore = useAuthStore();
const toastStore = useToastStore();

const email = ref('');
const password = ref('');
const isLoading = ref(false);
const isGoogleLoading = ref(false);

async function handleGoogleSignup() {
    isGoogleLoading.value = true;
    try {
        await authStore.startGoogleOAuth();
    } catch (err) {
        toastStore.error(err.message || 'Google OAuth failed to initialize.');
        isGoogleLoading.value = false;
    }
}

async function handleEmailRegister() {
    isLoading.value = true;
    try {
        await authStore.register(email.value, password.value);
        toastStore.success('Account created and signed in!');
        router.push('/');
    } catch (err) {
        toastStore.error(err.message || 'Failed to create account.');
    } finally {
        isLoading.value = false;
    }
}
</script>
