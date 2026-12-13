<template>
    <div class="space-y-4">
        <div class="space-y-1">
            <label
                :for="`${fieldId}-email`"
                class="label-text text-xs font-semibold text-base-content/70"
                >Email Address</label
            >
            <input
                :id="`${fieldId}-email`"
                v-model="email"
                type="email"
                autocomplete="email"
                required
                placeholder="you@example.com"
                class="input input-sm input-bordered w-full rounded-lg bg-base-100 text-base-content"
            />
        </div>
        <div class="space-y-1">
            <label
                :for="`${fieldId}-password`"
                class="label-text text-xs font-semibold text-base-content/70"
                >Password</label
            >
            <input
                :id="`${fieldId}-password`"
                v-model="password"
                type="password"
                :autocomplete="passwordAutocomplete"
                required
                :minlength="passwordMinlength"
                :placeholder="passwordPlaceholder"
                class="input input-sm input-bordered w-full rounded-lg bg-base-100 text-base-content"
            />
        </div>
    </div>
</template>

<script setup>
import { useId } from 'vue'

const email = defineModel('email', { type: String, default: '' })
const password = defineModel('password', { type: String, default: '' })

defineProps({
    passwordAutocomplete: { type: String, default: 'current-password' },
    passwordMinlength: { type: [Number, String], default: undefined },
    passwordPlaceholder: { type: String, default: '••••••••' },
})

const fieldId = useId()
</script>
