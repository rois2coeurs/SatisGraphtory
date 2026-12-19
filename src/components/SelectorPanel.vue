<script setup>
import { computed } from 'vue';
import { isLogisticOrContainer } from '../graph/nodeKinds';
import { isStorageNode } from '../graph/storage';
import { canToggleInfiniteSource, isInfiniteSource } from '../graph/infiniteSource';
import { useEngine } from '../composables/useEngine';
import { useDatabaseStore } from '../stores/database';
import TierSwitcher from './selector/TierSwitcher.vue';
import OverclockThroughput from './selector/OverclockThroughput.vue';
import StorageEditor from './selector/StorageEditor.vue';
import InfiniteSourceEditor from './selector/InfiniteSourceEditor.vue';

// Floating panel editing the selected node (or path): tier, overclock and
// throughput, storage config, infinite source. Every edit goes through the
// engine; nodes aren't reactive, so everything read from them depends on
// engine.state.revision.
const engine = useEngine();
const db = useDatabaseStore();

const selectedNode = computed(() => engine.state.selectedNode || null);
// the selected node, else the selected path (link), else null
const selected = computed(() => selectedNode.value || engine.state.selectedPath || null);

const sortedItems = computed(() => {
    const list = db.tables.item.filter(item => !item.hidden).slice();
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
});

// Which sections to show for the current selection.
const sections = computed(() => {
    engine.state.revision;
    const target = selected.value;
    if (!target) return null;
    const node = selectedNode.value;
    const result = {
        tiers: (target.upgradeTypes?.length ?? 0) > 1,
        overclock: !!node && !!node.machine && !isLogisticOrContainer(node),
        storage: !!node && isStorageNode(node),
        infiniteSource: !!node && (canToggleInfiniteSource(node) || isInfiniteSource(node)),
    };
    result.any = result.tiers || result.overclock || result.storage || result.infiniteSource;
    return result;
});
</script>

<template>
    <v-card
        v-if="sections && sections.any"
        class="selector-panel"
        elevation="8"
    >
        <TierSwitcher
            v-if="sections.tiers || sections.overclock"
            :target="selected"
            :switchable="sections.tiers"
        />

        <v-card-text>
            <OverclockThroughput
                v-if="sections.overclock"
                :node="selectedNode"
            />

            <StorageEditor
                v-if="sections.storage"
                :node="selectedNode"
                :items="sortedItems"
            />

            <InfiniteSourceEditor
                v-if="sections.infiniteSource"
                :node="selectedNode"
                :items="sortedItems"
            />
        </v-card-text>
    </v-card>
</template>

<style scoped>
.selector-panel {
  position: absolute;
  /* --drawer-width is set on v-app (App.vue) */
  left: calc(var(--drawer-width) + 20px);
  bottom: 20px;
  min-width: 320px;
  max-width: 420px;
  z-index: 1200;
}
</style>
