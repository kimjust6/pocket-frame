<template>
    <div class="relative min-h-[calc(100vh-80px)] overflow-hidden pt-20">
        <!-- Background Effects -->
        <div
            class="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-base-100 to-secondary/10"
        >
            <div
                class="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]"
            ></div>
            <slot name="effects" />
        </div>
        <slot />
    </div>
</template>
