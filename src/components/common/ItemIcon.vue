<script setup>
// Square item/machine icon (v-avatar + v-img) used in lists and panels.
defineProps({
    src: { type: String, default: undefined },
    alt: { type: String, default: undefined },
    size: { type: [Number, String], default: 20 },
});
</script>

<template>
    <v-avatar
        :size="size"
        rounded="0"
    >
        <v-img
            :src="src"
            :alt="alt"
        />
    </v-avatar>
</template>
