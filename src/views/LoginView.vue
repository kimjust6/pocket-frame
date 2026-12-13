<template>
    <AuthLayout
        eyebrow="Sign in"
        title="Welcome back"
        subtitle="Sign in to manage your photo frame."
        google-label="Continue with Google"
        :is-google-loading="isGoogleLoading"
        alt-route="/register"
        alt-label="Create account →"
        legal-text="By signing in, you agree to our Terms of Service and Privacy Policy."
        @google-auth="handleGoogleLogin"
    >
        <form @submit.prevent="handleEmailLogin" class="space-y-4">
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
                    autocomplete="current-password"
                    required
                    placeholder="••••••••"
                    class="input input-bordered input-sm w-full bg-base-100 text-base-content rounded-lg"
                />
            </div>
            <button
                type="submit"
                :disabled="isLoading"
                class="btn btn-primary btn-sm w-full rounded-lg font-bold text-primary-content mt-2"
            >
                <span v-if="isLoading" class="loading loading-spinner loading-xs"></span>
                Sign in with Password
            </button>
        </form>
    </AuthLayout>
</template>

<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AuthLayout from '@/components/AuthLayout.vue';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const toastStore = useToastStore();

const email = ref('');
const password = ref('');
const isLoading = ref(false);
const isGoogleLoading = ref(false);

async function handleGoogleLogin() {
    isGoogleLoading.value = true;
    try {
        await authStore.startGoogleOAuth();
    } catch (err) {
        toastStore.error(err.message || 'Google OAuth failed to initialize.');
        isGoogleLoading.value = false;
    }
}

async function handleEmailLogin() {
    isLoading.value = true;
    try {
        await authStore.login(email.value, password.value);
        toastStore.success('Signed in successfully!');
        const redirectTarget = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') && !route.query.redirect.startsWith('//')
            ? route.query.redirect
            : '/';
        router.push(redirectTarget);
    } catch (err) {
        toastStore.error(err.message || 'Invalid email or password.');
    } finally {
        isLoading.value = false;
    }
}
</script>
