<script setup>
// Square item/machine icon used in lists and panels.
// A plain <img>, not v-avatar + v-img: those are far heavier to mount
// (wrappers, load state, fade-in), and lists such as the search dialog
// render well over a hundred icons at once (Ctrl+K opened ~2x faster).
// The `v-avatar` class is kept only as a marker: Vuetify sizes the gap
// after a list item's prepend by `.v-list-item__prepend > .v-avatar`.
defineProps({
    src: { type: String, default: undefined },
    alt: { type: String, default: undefined },
    size: { type: [Number, String], default: 20 },
});
</script>

<template>
    <img
        v-if="src"
        class="item-icon v-avatar rounded-0"
        :src="src"
        :alt="alt"
        :style="{ width: `${size}px`, height: `${size}px` }"
        draggable="false"
        decoding="async"
    >
    <span
        v-else
        class="item-icon v-avatar rounded-0"
        :style="{ width: `${size}px`, height: `${size}px` }"
        aria-hidden="true"
    />
</template>

<style scoped>
.item-icon {
  object-fit: contain;
}
</style>
