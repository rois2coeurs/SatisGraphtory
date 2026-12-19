<script setup>
import { computed } from 'vue';
import { useEngine } from '../../composables/useEngine';

// Centred hint over an empty canvas; never blocks the canvas around it.
const emit = defineEmits(['search']);
const engine = useEngine();

const empty = computed(() => {
    engine.state.revision;
    return !engine.graphData?.nodes.length;
});
</script>

<template>
    <div
        v-if="empty"
        class="empty-hint"
    >
        <v-sheet
            class="empty-hint-card pa-5 text-center"
            rounded="lg"
            elevation="2"
        >
            <v-icon
                size="40"
                color="secondary"
                class="mb-2"
            >
                mdi-factory
            </v-icon>
            <p class="text-body-1 mb-4">
                Pick a machine from the palette or press
                <kbd class="key">Ctrl</kbd>+<kbd class="key">K</kbd>
            </p>
            <v-btn
                color="secondary"
                variant="flat"
                prepend-icon="mdi-magnify"
                @click="emit('search')"
            >
                Search machines
            </v-btn>
        </v-sheet>
    </div>
</template>

<style scoped>
.empty-hint {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    pointer-events: none;
}
.empty-hint-card {
    pointer-events: auto;
    max-width: 340px;
}
/* base .key style lives in app.css */
.key {
    padding: 0 6px;
    margin: 0 2px;
    font-size: 0.85em;
}
</style>
