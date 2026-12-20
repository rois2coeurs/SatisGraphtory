<script setup>
// Banner at the top of the canvas while connect mode is on (connectMode.js):
// says what to tap next, with a button to leave the mode.
import { computed } from "vue";

const props = defineProps({
    engine: { type: Object, required: true },
});

const state = props.engine.state;

const text = computed(() => {
    const source = state.connectSource;
    if (!source) return "Connect: pick where the belt starts";
    const name = (source.instance && source.instance.name) || "this node";
    return `From ${name}: pick where it goes`;
});
</script>

<template>
    <div
        v-if="state.connectMode"
        class="connect-hint"
        role="status"
    >
        <v-sheet
            class="d-flex align-center pl-3 pr-1 py-1"
            elevation="3"
            rounded="xl"
        >
            <v-icon
                icon="mdi-vector-polyline-plus"
                size="small"
                color="primary"
                class="mr-2"
            />
            <span class="connect-hint-text">{{ text }}</span>
            <v-btn
                variant="text"
                size="small"
                class="ml-2"
                @click="engine.setConnectMode(false)"
            >
                Done
            </v-btn>
        </v-sheet>
    </div>
</template>

<style scoped>
.connect-hint {
    position: absolute;
    top: 12px;
    left: 12px;
    right: 12px;
    z-index: 6;
    display: flex;
    justify-content: center;
    pointer-events: none;
}
.connect-hint > * {
    pointer-events: auto;
}
.connect-hint-text {
    font-size: 0.875rem;
    line-height: 1.25;
}
</style>
