<template>
    <div :class="containerClass" class="overflow-hidden rounded-full">
        <img
            v-if="src"
            :src="src"
            :alt="alt"
            class="h-full w-full object-cover"
        />
        <span
            v-else
            :class="fallbackClass"
            class="flex h-full w-full items-center justify-center font-bold"
        >
            {{ initial }}
        </span>
    </div>
</template>

<script setup>
defineProps({
    src: {
        type: String,
        default: '',
    },
    initial: {
        type: String,
        default: 'U',
    },
    alt: {
        type: String,
        default: 'Avatar',
    },
    containerClass: {
        type: String,
        default: 'w-10',
    },
    fallbackClass: {
        type: String,
        default: 'bg-neutral text-xl text-neutral-content',
    },
});
</script>
