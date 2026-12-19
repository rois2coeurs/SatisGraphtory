<script setup>
// Menu opened by a missing-item icon on the canvas: the nodes the clicked
// node can be linked to for that item, nearest first, or a way to add one.
import { computed } from 'vue';
import { useEngine } from '../composables/useEngine';
import { nodeLabel } from '../graph/edgeActions';
import { rowById } from '../graph/tableIndex';
import { isLogisticOrContainer } from '../graph/nodeKinds';
import constants from '../graph/constants';
import ItemIcon from './common/ItemIcon.vue';

const emit = defineEmits(['search']);

const engine = useEngine();

const menu = computed(() => engine.state.missingItemMenu);
const target = computed(() => menu.value ? [menu.value.x, menu.value.y] : [0, 0]);
const item = computed(() => menu.value ? rowById(engine.tables().item, menu.value.itemId) : null);
const needs = computed(() => !!menu.value && menu.value.side === 'in');

const open = computed({
    get: () => !!menu.value,
    set: (value) => {
        if (!value) engine.closeMissingItemMenu();
    },
});

const candidates = computed(() => {
    if (!menu.value) return [];
    // re-evaluate after graph edits
    void engine.state.revision;
    const { node, itemId, side } = menu.value;
    return engine.linkCandidates(node, itemId, side).slice(0, 8);
});

const title = computed(() => {
    if (!item.value) return '';
    return needs.value ? `Get ${item.value.name} from` : `Send ${item.value.name} to`;
});

const nodeIcon = (node) =>
    (node.instance && node.instance.icon) || (node.machine && node.machine.icon) || constants.fallbackMachineIcon;

// Second line of a candidate: its recipe (machines) and its distance.
const describe = ({ node, distance }) => {
    const recipe = !isLogisticOrContainer(node) && node.data && node.data.recipe;
    const cells = distance / constants.gridSize;
    const away = `${cells < 10 ? cells.toFixed(1) : Math.round(cells)} cells away`;
    return recipe && recipe.name ? `${recipe.name} · ${away}` : away;
};

function connect(other) {
    const { node, side } = menu.value;
    engine.closeMissingItemMenu();
    if (side === 'in') engine.connect(other, node);
    else engine.connect(node, other);
}

function search() {
    const name = item.value ? item.value.name : '';
    engine.closeMissingItemMenu();
    emit('search', name);
}
</script>

<template>
    <v-menu
        v-model="open"
        :target="target"
        location-strategy="connected"
        location="bottom start"
    >
        <v-list
            v-if="menu && item"
            density="compact"
            min-width="240"
        >
            <v-list-subheader>
                {{ title }}
            </v-list-subheader>
            <v-list-item
                v-for="candidate in candidates"
                :key="candidate.node.id"
                :title="nodeLabel(candidate.node)"
                :subtitle="describe(candidate)"
                @click="connect(candidate.node)"
            >
                <template #prepend>
                    <ItemIcon
                        :src="nodeIcon(candidate.node)"
                        :size="28"
                        class="mr-3"
                    />
                </template>
            </v-list-item>
            <v-list-item
                v-if="!candidates.length"
                disabled
            >
                No free {{ needs ? 'source' : 'consumer' }} in the graph
            </v-list-item>
            <v-divider />
            <v-list-item @click="search">
                <template #prepend>
                    <v-icon>mdi-plus</v-icon>
                </template>
                {{ needs ? `Add a machine that makes ${item.name}` : `Search for ${item.name}` }}
            </v-list-item>
        </v-list>
    </v-menu>
</template>
