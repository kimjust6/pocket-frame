<template>
    <div
        class="grid min-h-screen grid-cols-1 bg-base-100 md:grid-cols-[1.1fr_1fr]"
    >
        <!-- Left panel -->
        <div
            class="hidden flex-col justify-between border-r border-base-content/10 bg-base-200 p-14 md:flex"
        >
            <div
                class="flex items-center gap-2.5 text-lg font-bold text-base-content"
            >
                <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    class="text-primary"
                >
                    <path
                        d="M6 2a2 2 0 0 0-2 2v18l8-5 8 5V4a2 2 0 0 0-2-2H6z"
                    />
                </svg>
                <span>Pocket Frame</span>
            </div>
            <div
                class="max-w-[420px] font-serif text-3xl leading-snug text-base-content"
            >
                Every photo, album, and memory worth keeping —
                <span class="font-serif italic text-primary"
                    >framed, not lost.</span
                >
            </div>
            <div class="text-xs text-base-content/50">
                Trusted by users who never want to forget a moment again.
            </div>
        </div>

        <!-- Right panel -->
        <div class="flex items-center justify-center bg-base-100 p-8 sm:p-10">
            <div class="flex w-full max-w-[380px] flex-col">
                <!-- Mobile Brand Header -->
                <div
                    class="mb-8 flex items-center gap-2.5 text-base font-bold text-base-content md:hidden"
                >
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        class="text-primary"
                    >
                        <path
                            d="M6 2a2 2 0 0 0-2 2v18l8-5 8 5V4a2 2 0 0 0-2-2H6z"
                        />
                    </svg>
                    <span>Pocket Frame</span>
                </div>

                <p
                    class="mb-2 text-[12.5px] font-semibold uppercase tracking-wider text-base-content/50"
                >
                    {{ eyebrow }}
                </p>
                <h1
                    class="mb-2 text-3xl font-bold tracking-tight text-base-content"
                >
                    {{ title }}
                </h1>
                <p class="mb-8 text-sm leading-relaxed text-base-content/70">
                    {{ subtitle }}
                </p>

                <!-- Google OAuth Button -->
                <button
                    type="button"
                    @click="$emit('google-auth')"
                    :disabled="isGoogleLoading || isDisabled"
                    class="btn btn-block flex h-auto items-center justify-center gap-3 rounded-lg border-none bg-base-content py-3.5 text-[14.5px] font-semibold normal-case text-base-100 shadow-sm transition-transform hover:bg-base-content/90 active:scale-[0.99]"
                >
                    <svg class="h-5 w-5" viewBox="0 0 24 24">
                        <path
                            fill="currentColor"
                            d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.16-7.27 1.94 0 3.73.53 5.3 2.07l1.96-1.96C16.91 2.97 14.76 2 12.16 2 6.6 2 2.08 6.53 2.08 12.2S6.6 22.41 12.16 22.41c4.42 0 8.12-2.31 9.75-5.9 1.16-2.55 1.16-5.41.93-5.41z"
                        />
                    </svg>
                    <span>{{
                        isGoogleLoading ? 'Connecting...' : googleLabel
                    }}</span>
                </button>

                <div class="divider my-6 text-xs text-base-content/40">or</div>

                <!-- Form Slot -->
                <slot />

                <div
                    class="mt-6 flex items-center justify-between border-t border-base-content/10 pt-4"
                >
                    <router-link
                        to="/"
                        class="flex items-center gap-1 text-xs font-medium text-base-content/60 hover:text-base-content"
                    >
                        ← Back to home
                    </router-link>
                    <router-link
                        :to="altRoute"
                        class="text-xs font-semibold text-primary hover:underline"
                    >
                        {{ altLabel }}
                    </router-link>
                </div>

                <p
                    class="mt-6 text-[11px] leading-relaxed text-base-content/50"
                >
                    {{ legalText }}
                </p>
            </div>
        </div>
    </div>
</template>

<script setup>
defineProps({
    eyebrow: { type: String, required: true },
    title: { type: String, required: true },
    subtitle: { type: String, required: true },
    googleLabel: { type: String, required: true },
    isGoogleLoading: { type: Boolean, default: false },
    isDisabled: { type: Boolean, default: false },
    altRoute: { type: String, required: true },
    altLabel: { type: String, required: true },
    legalText: { type: String, required: true },
})

defineEmits(['google-auth'])
</script>
