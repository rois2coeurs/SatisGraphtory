<script setup>
import { computed } from 'vue';
import { isLogisticOrContainer } from '../../graph/nodeKinds';
import { isStorageNode } from '../../graph/storage';
import { canToggleInfiniteSource, isInfiniteSource } from '../../graph/infiniteSource';
import { useEngine } from '../../composables/useEngine';
import { useDatabaseStore } from '../../stores/database';
import TierSwitcher from '../selector/TierSwitcher.vue';
import OverclockThroughput from '../selector/OverclockThroughput.vue';
import StorageEditor from '../selector/StorageEditor.vue';
import InfiniteSourceEditor from '../selector/InfiniteSourceEditor.vue';
import { recipeInfo } from '../selector/recipeRates';
import InspectorHeader from './InspectorHeader.vue';
import RecipeFormula from './RecipeFormula.vue';
import { machineIcon, machineName, nodeTitle, tierLabel } from './labels';

// Inspector of one selected node: what it makes, its tier, overclock and
// rates, storage / infinite-source settings, Duplicate and Delete. Every
// edit goes through the engine; nodes aren't reactive, so everything read
// from them depends on engine.state.revision.
const props = defineProps({
    node: { type: Object, required: true },
});

const engine = useEngine();
const db = useDatabaseStore();

const sortedItems = computed(() => {
    const list = db.tables.item.filter(item => !item.hidden).slice();
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
});

const header = computed(() => {
    engine.state.revision;
    const node = props.node;
    const machine = machineName(node);
    const tier = tierLabel(node);
    return {
        title: nodeTitle(node),
        subtitle: tier && !machine.endsWith(tier) ? `${machine} ${tier}` : machine,
        image: machineIcon(node),
        recipe: recipeInfo(node),
    };
});

// Which sections to show.
const sections = computed(() => {
    engine.state.revision;
    const node = props.node;
    return {
        tiers: (node.upgradeTypes?.length ?? 0) > 1,
        overclock: !!node.machine && !isLogisticOrContainer(node),
        storage: isStorageNode(node),
        infiniteSource: canToggleInfiniteSource(node) || isInfiniteSource(node),
    };
});

function duplicate() {
    const copy = engine.duplicateNode(props.node);
    if (copy) engine.selectNode(copy);
}

function remove() {
    engine.deleteNode(props.node);
}
</script>

<template>
    <InspectorHeader
        :title="header.title"
        :subtitle="header.subtitle"
        :image="header.image"
    >
        <RecipeFormula
            v-if="header.recipe"
            :node="node"
            :info="header.recipe"
        />
    </InspectorHeader>

    <div class="inspector-body">
        <TierSwitcher
            :target="node"
            :switchable="sections.tiers"
        />

        <OverclockThroughput
            v-if="sections.overclock"
            :node="node"
            class="mt-2"
        />

        <StorageEditor
            v-if="sections.storage"
            :node="node"
            :items="sortedItems"
        />

        <InfiniteSourceEditor
            v-if="sections.infiniteSource"
            :node="node"
            :items="sortedItems"
        />
    </div>

    <div class="inspector-actions">
        <v-btn
            variant="tonal"
            prepend-icon="mdi-content-duplicate"
            @click="duplicate"
        >
            Duplicate
        </v-btn>
        <v-spacer />
        <v-btn
            variant="tonal"
            color="error"
            prepend-icon="mdi-delete"
            @click="remove"
        >
            Delete
        </v-btn>
    </div>
</template>

<style scoped>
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
