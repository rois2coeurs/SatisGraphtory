<script setup>
import { computed } from 'vue';
import { useEngine } from '../../composables/useEngine';
import NodeInspector from './NodeInspector.vue';
import InspectorEmpty from './InspectorEmpty.vue';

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
        <InspectorEmpty v-else />
    </div>
</template>

<style scoped>
.inspector-panel {
    display: flex;
    flex-direction: column;
    min-height: 100%;
}
</style>
