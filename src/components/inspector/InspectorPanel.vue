<script setup>
import { computed } from 'vue';
import { useEngine } from '../../composables/useEngine';
import NodeInspector from './NodeInspector.vue';
import LinkInspector from './LinkInspector.vue';
import MultiInspector from './MultiInspector.vue';
import FactorySummary from './FactorySummary.vue';

// Contents of the inspector: the view for the current selection (one node,
// one belt or pipe, several nodes, or nothing).
const engine = useEngine();

const view = computed(() => {
    if (engine.state.selectedPath) return 'link';
    const count = engine.state.selectedCount || 0;
    if (count === 1 && engine.state.selectedNode) return 'node';
    if (count > 1) return 'multi';
    return 'empty';
});
</script>

<template>
    <div class="inspector-panel">
        <NodeInspector
            v-if="view === 'node'"
            :node="engine.state.selectedNode"
        />
        <LinkInspector
            v-else-if="view === 'link'"
            :link="engine.state.selectedPath"
        />
        <MultiInspector v-else-if="view === 'multi'" />
        <FactorySummary v-else />
    </div>
</template>

<style scoped>
.inspector-panel {
    display: flex;
    flex-direction: column;
    min-height: 100%;
}
</style>

<style>
/* Layout shared by every inspector view: a body that grows, and an action
   row that sticks to the bottom of the drawer. */
.inspector-body {
    flex: 1 1 auto;
    padding: 8px 16px 16px;
}
.inspector-actions {
    position: sticky;
    bottom: 0;
    display: flex;
    gap: 8px;
    padding: 12px 16px;
    border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    background: rgb(var(--v-theme-surface));
}
</style>
