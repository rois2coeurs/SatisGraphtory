<script setup>
import { useEngine } from '../composables/useEngine';
import constants from '../graph/constants';

const { fitDurationMs } = constants;

const engine = useEngine();

const buttons = [
    { icon: 'mdi-minus', label: 'Zoom out', key: '−', action: () => engine.zoomBy(1 / engine.zoomStep) },
    { icon: 'mdi-plus', label: 'Zoom in', key: '+', action: () => engine.zoomBy(engine.zoomStep) },
    { icon: 'mdi-fit-to-screen-outline', label: 'Fit to graph', key: 'F', action: () => engine.fitToGraph(undefined, { duration: fitDurationMs }) },
];
</script>

<template>
    <v-sheet
        class="zoom-controls d-flex"
        elevation="3"
        rounded
    >
        <!-- connect mode (graph/connectMode.js): tap a source, then a target -->
        <v-tooltip location="top">
            <template #activator="{ props: tooltipProps }">
                <v-btn
                    v-bind="tooltipProps"
                    icon="mdi-vector-polyline-plus"
                    aria-label="Connect mode"
                    :aria-pressed="engine.state.connectMode ? 'true' : 'false'"
                    :variant="engine.state.connectMode ? 'flat' : 'text'"
                    :color="engine.state.connectMode ? 'primary' : undefined"
                    size="small"
                    @click="engine.toggleConnectMode()"
                />
            </template>
            Connect mode: tap two machines <span class="key">C</span>
        </v-tooltip>
        <v-divider
            vertical
            class="my-1"
        />
        <v-tooltip
            v-for="button in buttons"
            :key="button.label"
            location="top"
        >
            <template #activator="{ props: tooltipProps }">
                <v-btn
                    v-bind="tooltipProps"
                    :icon="button.icon"
                    :aria-label="button.label"
                    variant="text"
                    size="small"
                    @click="button.action"
                />
            </template>
            {{ button.label }} <span class="key">{{ button.key }}</span>
        </v-tooltip>
    </v-sheet>
</template>

<style scoped>
.zoom-controls {
    position: absolute;
    bottom: 16px;
    right: 16px;
    /* above the canvas, below Vuetify's drawers, scrims and sheets (1000+) */
    z-index: 5;
}

/* base .key style lives in app.css */
.key {
    margin-left: 6px;
    padding: 0 5px;
    font-size: 0.85em;
}
</style>
