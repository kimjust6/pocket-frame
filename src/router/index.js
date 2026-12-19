import { createRouter, createWebHistory } from 'vue-router'
import { pb } from '@/lib/pocketbase'

import SlideshowView from '@/views/SlideshowView.vue'

const routes = [
    {
        path: '/',
        name: 'slideshow',
        component: SlideshowView,
        meta: { requiresAuth: true, hideHeader: true },
    },
    {
        path: '/settings',
        name: 'settings',
        component: () => import('@/views/SettingsView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/profile',
        name: 'profile',
        component: () => import('@/views/ProfileView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/profile/edit',
        name: 'profile-edit',
        component: () => import('@/views/ProfileEditView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/login',
        name: 'login',
        component: () => import('@/views/LoginView.vue'),
        meta: { guestOnly: true, hideHeader: true },
    },
    {
        path: '/register',
        name: 'register',
        component: () => import('@/views/RegisterView.vue'),
        meta: { guestOnly: true, hideHeader: true },
    },
    {
        path: '/auth/oauth/redirect',
        name: 'oauth-redirect',
        component: () => import('@/views/OAuthRedirectView.vue'),
        meta: { hideHeader: true },
    },
    {
        path: '/:pathMatch(.*)*',
        redirect: '/',
    },
]

const router = createRouter({
    history: createWebHistory(),
    routes,
})

router.beforeEach((to) => {
    const isAuthed = pb.authStore.isValid && !!pb.authStore.model

    if (!isAuthed && pb.authStore.token) {
        pb.authStore.clear()
    }

    if (to.meta.requiresAuth && !isAuthed) {
        return { path: '/login', query: { redirect: to.fullPath } }
    }
    if (to.meta.guestOnly && isAuthed) {
        return '/'
    }
    return true
})

export default router
