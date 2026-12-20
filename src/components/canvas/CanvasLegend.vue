<script setup>
// Small card in the canvas' bottom-left corner explaining the status
// colours and glyphs and the "actual/max" numbers. Collapsible; the choice
// is remembered.
import { ref } from "vue";
import { FORMAT_LEGEND, STATUS_LEGEND } from "../../graph/render/legend";
import { localStore, safeGet, safeSet } from "../../safeStorage";
import { LEGEND_COLLAPSED_KEY } from "../../storageKeys";

// Collapsed until the user opens it once: expanded, it covers a large part of
// the canvas (and the zoom controls on phones).
const collapsed = ref(safeGet(localStore, LEGEND_COLLAPSED_KEY) !== "0");

const toggle = () => {
    collapsed.value = !collapsed.value;
    safeSet(localStore, LEGEND_COLLAPSED_KEY, collapsed.value ? "1" : "0");
};
</script>

<template>
    <v-sheet
        class="canvas-legend"
        :class="{ 'canvas-legend--collapsed': collapsed }"
        elevation="2"
        rounded
    >
        <button
            type="button"
            class="canvas-legend__header"
            :aria-expanded="!collapsed"
            aria-controls="canvas-legend-body"
            @click="toggle"
        >
            <v-icon
                size="small"
                icon="mdi-map-legend"
            />
            <span>Legend</span>
            <v-icon
                size="small"
                class="ml-auto"
                :icon="collapsed ? 'mdi-chevron-up' : 'mdi-chevron-down'"
            />
        </button>
        <div
            v-show="!collapsed"
            id="canvas-legend-body"
            class="canvas-legend__body"
        >
            <div
                v-for="entry in STATUS_LEGEND"
                :key="entry.status"
                class="canvas-legend__row"
            >
                <span
                    class="canvas-legend__symbol"
                    aria-hidden="true"
                >
                    <span
                        class="canvas-legend__swatch"
                        :style="{ background: entry.color }"
                    />
                    <span :class="'status-' + entry.status">{{ entry.glyph }}</span>
                </span>
                <span>{{ entry.text }}</span>
            </div>
            <v-divider class="my-1" />
            <div
                v-for="entry in FORMAT_LEGEND"
                :key="entry.text"
                class="canvas-legend__row"
            >
                <span class="canvas-legend__symbol canvas-legend__format">{{ entry.symbol }}</span>
                <span>{{ entry.text }}</span>
            </div>
        </div>
    </v-sheet>
</template>

<style scoped>
.canvas-legend {
    position: absolute;
    left: 12px;
    bottom: 12px;
    z-index: 5;
    width: 300px;
    /* leave room for the zoom controls in the bottom-right corner */
    max-width: calc(100% - 180px);
    max-height: calc(100% - 24px);
    overflow-y: auto;
    font-size: 0.75rem;
    line-height: 1.3;
    font-variant-numeric: tabular-nums;
    opacity: 0.96;
}
.canvas-legend--collapsed {
    width: auto;
}
.canvas-legend__header {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 6px 10px;
    font-weight: 600;
    font-size: 0.8125rem;
    color: inherit;
    cursor: pointer;
}
.canvas-legend__body {
    padding: 0 10px 8px;
}
.canvas-legend__row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 2px 0;
}
.canvas-legend__symbol {
    flex: 0 0 52px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 700;
}
.canvas-legend__swatch {
    display: inline-block;
    width: 18px;
    height: 6px;
    border-radius: 3px;
}
.canvas-legend__format {
    color: rgba(var(--v-theme-on-surface), 0.8);
}
.status-ok { color: var(--status-ok-text); }
.status-under { color: var(--status-under-text); }
.status-over { color: var(--status-over-text); }
.status-idle { color: var(--status-idle-text); }
</style>
