<template>
    <PageBackground>
        <template #effects>
            <div
                class="absolute inset-0 bg-gradient-to-t from-base-100 via-base-100/50 to-transparent"
            ></div>
            <div
                class="absolute left-1/2 top-1/3 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 opacity-50 blur-[120px]"
            ></div>
        </template>

        <div class="container relative z-10 mx-auto max-w-4xl px-4 py-12">
            <!-- Profile Card -->
            <div
                class="card border border-base-content/10 bg-base-100/60 shadow-2xl backdrop-blur-md"
            >
                <div class="card-body p-8 md:p-10">
                    <div
                        class="flex flex-col items-center gap-8 md:flex-row md:items-start md:gap-12"
                    >
                        <!-- Avatar -->
                        <div class="flex-shrink-0">
                            <div class="avatar placeholder">
                                <UserAvatar
                                    :src="authStore.avatarUrl"
                                    :initial="authStore.userInitial"
                                    alt="Avatar"
                                    container-class="w-32 md:w-40 ring-4 ring-primary/20 ring-offset-base-100 ring-offset-4 shadow-xl shadow-primary/10 transition-transform hover:scale-105 duration-300"
                                    fallback-class="bg-gradient-to-br from-primary to-secondary text-primary-content text-5xl"
                                />
                            </div>
                        </div>

                        <!-- Right Info -->
                        <div
                            class="w-full flex-grow space-y-6 text-center md:text-left"
                        >
                            <div class="space-y-2">
                                <div
                                    class="flex flex-col items-center gap-4 md:flex-row"
                                >
                                    <h2
                                        class="bg-gradient-to-r from-base-content to-base-content/70 bg-clip-text text-2xl font-bold text-transparent md:text-3xl"
                                    >
                                        {{
                                            user?.name ||
                                            user?.email?.split('@')[0]
                                        }}
                                    </h2>
                                    <router-link
                                        to="/profile/edit"
                                        class="btn btn-secondary btn-sm gap-2 shadow-lg shadow-secondary/20 transition-all duration-300 hover:scale-105"
                                    >
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            class="h-4 w-4"
                                            viewBox="0 0 20 20"
                                            fill="currentColor"
                                        >
                                            <path
                                                d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                                            />
                                        </svg>
                                        Edit Profile
                                    </router-link>
                                </div>
                                <p class="text-base-content/60">
                                    {{ user?.email }}
                                </p>
                            </div>

                            <!-- Bio -->
                            <div
                                v-if="user?.bio"
                                class="rounded-xl border border-base-content/5 bg-base-200/50 p-4 text-left"
                            >
                                <p class="leading-relaxed text-base-content/80">
                                    {{ user.bio }}
                                </p>
                            </div>

                            <!-- Stats Row -->
                            <div
                                class="flex flex-wrap justify-center gap-4 md:justify-start"
                            >
                                <div
                                    class="stat min-w-[140px] rounded-xl bg-base-200/50 p-4"
                                >
                                    <div class="stat-title text-xs">
                                        Member Since
                                    </div>
                                    <div
                                        class="stat-value text-lg text-primary"
                                    >
                                        {{ memberSinceDate }}
                                    </div>
                                </div>
                                <div
                                    v-if="user?.shortHand"
                                    class="stat min-w-[140px] rounded-xl bg-base-200/50 p-4"
                                >
                                    <div class="stat-title text-xs">Handle</div>
                                    <div
                                        class="stat-value text-lg text-secondary"
                                    >
                                        @{{ user.shortHand }}
                                    </div>
                                </div>
                            </div>

                            <!-- Quick Actions -->
                            <div
                                class="flex flex-wrap justify-center gap-3 pt-2 md:justify-start"
                            >
                                <router-link
                                    to="/"
                                    class="btn btn-ghost btn-sm gap-2 border border-base-content/10 hover:border-primary/30 hover:bg-primary/5"
                                >
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        class="h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                    >
                                        <path
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            stroke-width="2"
                                            d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                                        />
                                    </svg>
                                    Slideshow
                                </router-link>
                                <router-link
                                    to="/settings"
                                    class="btn btn-ghost btn-sm gap-2 border border-base-content/10 hover:border-primary/30 hover:bg-primary/5"
                                >
                                    Settings
                                </router-link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </PageBackground>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import PageBackground from '@/components/PageBackground.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()
const user = computed(() => authStore.user)

const memberSinceDate = computed(() => {
    if (!user.value?.created) return 'Recent'
    try {
        const d = new Date(user.value.created)
        if (Number.isNaN(d.getTime())) return user.value.created
        return d.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        })
    } catch {
        return user.value.created
    }
})

onMounted(async () => {
    await authStore.refreshAuth()
    if (!authStore.isAuthenticated) {
        router.replace('/login')
    }
})
</script>
