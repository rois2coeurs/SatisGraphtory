<script setup>
import { onMounted, ref } from "vue";
import * as d3 from "d3";
import { createGraphEngine } from "../graph/createGraphEngine";
import constants from "../graph/constants";
import CanvasLegend from "./canvas/CanvasLegend.vue";
import CanvasTooltip from "./canvas/CanvasTooltip.vue";
import ConnectModeHint from "./canvas/ConnectModeHint.vue";
import "../graph/canvas.css";

const props = defineProps({
    // returns the game data tables
    tables: { type: Function, required: true },
    // graph document loaded on mount
    initialGraph: { type: Object, default: null },
});

const engine = createGraphEngine({
    tables: props.tables,
    initialGraph: props.initialGraph,
});

const svgEl = ref(null);

// The status palette (constants.status) as CSS variables for canvas.css:
// --status-<name> is the palette colour; --status-<name>-day / -night a
// tint of it readable as text on the day / night canvas.
const statusVars = Object.fromEntries(
    Object.entries(constants.status).flatMap(([name, { color }]) => [
        [`--status-${name}`, color],
        [`--status-${name}-day`, d3.color(color).darker(name === "ok" ? 0.3 : 1.1).formatHex()],
        [`--status-${name}-night`, d3.color(color).brighter(name === "ok" ? 0.8 : 0.3).formatHex()],
    ]),
);

defineExpose({ engine });

// dev builds only: lets tools/bench/render-bench.mjs drive the engine
if (import.meta.env.DEV) window.__sgEngine = engine;

onMounted(() => {
    engine.mount(svgEl.value);
});
</script>

<template>
    <div
        class="graph-canvas"
        :style="statusVars"
    >
        <svg
            id="mainRender"
            ref="svgEl"
            class="graph-svg-root"
            role="group"
            aria-label="Factory canvas: Tab to the machines, arrows to follow belts, Enter to select"
        />
        <CanvasLegend />
        <CanvasTooltip :engine="engine" />
        <ConnectModeHint :engine="engine" />
    </div>
</template>

<style scoped>
.graph-canvas {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    min-width: 0;
    min-height: 0;
}
.graph-svg-root {
    width: 100%;
    height: 100%;
    flex: 1 1 auto;
    display: block;
}
</style>
