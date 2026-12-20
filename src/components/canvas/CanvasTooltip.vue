<script setup>
// Plain-language tooltip of the node or belt under the pointer, driven by
// engine.state.hover (nodeActions.js setHover). Appears after a short
// delay; follows the rates while shown.
import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import constants from "../../graph/constants";
import { describeLink, describeNode } from "../../graph/render/describe";
import { rowById } from "../../graph/tableIndex";

const props = defineProps({
    engine: { type: Object, required: true },
});

const SHOW_DELAY_MS = 350;
const MAX_WIDTH = 320;

// shallow: the hovered node / link must stay the raw graph object
const shown = shallowRef(null);
let timer = null;

watch(
    () => props.engine.state.hover,
    (hover) => {
        clearTimeout(timer);
        if (!hover) {
            shown.value = null;
            return;
        }
        // moving from one node or belt to the next swaps at once
        if (shown.value) {
            shown.value = hover;
            return;
        }
        timer = setTimeout(() => {
            shown.value = props.engine.state.hover;
        }, SHOW_DELAY_MS);
    },
);
onBeforeUnmount(() => clearTimeout(timer));

const itemName = (id) => {
    const row = rowById(props.engine.tables().item, Number(id));
    return row ? row.name : "?";
};

const content = computed(() => {
    // re-read the rates after every analysis
    void props.engine.state.revision;
    const hover = shown.value;
    if (!hover) return null;
    const { graphData } = props.engine;
    if (hover.kind === "node") {
        if (!graphData || !graphData.nodes.includes(hover.target)) return null;
        return describeNode(hover.target, itemName);
    }
    if (!graphData || !graphData.links.includes(hover.target)) return null;
    return describeLink(hover.target, itemName);
});

const canvasTop = () => {
    const svg = props.engine.svgElement;
    return svg ? svg.getBoundingClientRect().top : 0;
};

const style = computed(() => {
    const hover = shown.value;
    if (!hover) return {};
    const fitsRight = hover.x + MAX_WIDTH < window.innerWidth;
    return {
        // stay inside the canvas (not over the app bar)
        top: Math.max(canvasTop() + 8, Math.min(hover.y, window.innerHeight - 160)) + "px",
        ...(fitsRight
            ? { left: hover.x + "px" }
            : { right: window.innerWidth - hover.left + "px" }),
        maxWidth: MAX_WIDTH + "px",
    };
});

// no line break after the "/" of "20.1/min" (word joiner)
const unbroken = (text) => text.replace(/\//g, "/\u2060");

const glyph = (status) => (status ? constants.status[status].glyph : "");
</script>

<template>
    <div
        v-if="content"
        class="canvas-tooltip"
        role="tooltip"
        :style="style"
    >
        <div class="canvas-tooltip__title">
            {{ content.title }}
        </div>
        <div
            v-for="(line, index) in content.lines"
            :key="index"
            class="canvas-tooltip__line"
        >
            <span
                class="canvas-tooltip__glyph"
                :class="line.status ? 'status-' + line.status : null"
                aria-hidden="true"
            >{{ glyph(line.status) }}</span>
            <span>{{ unbroken(line.text) }}</span>
        </div>
    </div>
</template>

<style scoped>
.canvas-tooltip {
    position: fixed;
    z-index: 2000;
    pointer-events: none;
    padding: 8px 10px;
    border-radius: 6px;
    background: rgb(var(--v-theme-surface));
    color: rgb(var(--v-theme-on-surface));
    border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
    font-size: 0.8125rem;
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
}
.canvas-tooltip__title {
    font-weight: 600;
    margin-bottom: 4px;
}
.canvas-tooltip__line {
    display: flex;
    gap: 6px;
}
.canvas-tooltip__glyph {
    flex: 0 0 1em;
    text-align: center;
    font-weight: 700;
}
.status-ok { color: var(--status-ok-text); }
.status-under { color: var(--status-under-text); }
.status-over { color: var(--status-over-text); }
.status-idle { color: var(--status-idle-text); }
</style>
