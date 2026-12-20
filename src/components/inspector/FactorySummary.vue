<script setup>
import { computed } from 'vue';
import constants from '../../graph/constants';
import { summarizeFactory } from '../../graph/factorySummary';
import { rowById } from '../../graph/tableIndex';
import { round2 } from '../../graph/util';
import { useEngine } from '../../composables/useEngine';
import { useDatabaseStore } from '../../stores/database';
import ItemIcon from '../common/ItemIcon.vue';
import InspectorHeader from './InspectorHeader.vue';
import { linkTitle, nodeTitle } from './labels';

// Inspector with nothing selected: the factory summary (what the graph
// makes, what it takes in, its machines and its problems), from the live
// analysis. Clicking a problem selects the node or belt and centres it.
const engine = useEngine();
const db = useDatabaseStore();

// Re-read after every edit and every analysis (state.revision).
const summary = computed(() => {
    engine.state.revision;
    return summarizeFactory(engine.graphData);
});

const isEmpty = computed(() => {
    engine.state.revision;
    return !(engine.graphData && engine.graphData.nodes.length);
});

const item = (id) => rowById(db.tables.item, id);
const itemName = (id) => item(id)?.name || 'Item';
const itemRow = (id, rate) => ({ id, name: itemName(id), icon: item(id)?.icon, rate: round2(rate) });

const outputs = computed(() => summary.value.outputs.map((o) => itemRow(o.item, o.rate)));
const inputs = computed(() =>
    summary.value.inputs.map((i) => ({
        ...itemRow(i.item, i.rate),
        used: round2(i.used),
        partlyUsed: i.rate - i.used > 0.005,
    })),
);

const machines = computed(() =>
    summary.value.machines.map((group) => ({
        key: group.key,
        name: group.category === 'storage' ? 'Storage' : group.instance?.name || 'Machine',
        icon: group.instance?.icon,
        count: group.count,
    })),
);

const nodeById = (id) => engine.graphData.nodes.find((n) => n.id === id);
const percent = (efficiency) => `${Math.round((efficiency || 0) * 100)}%`;
const itemList = (ids) => ids.map(itemName).join(', ');

// One line of text per problem kind: [title, detail].
const describe = (p) => {
    const node = nodeById(p.nodeId);
    const name = node ? nodeTitle(node) : 'Node';
    switch (p.kind) {
    case 'missingInput':
        return [name, `No ${itemList(p.items)} coming in`];
    case 'underfed':
        return [
            name,
            `Underfed, runs at ${percent(p.efficiency)}` +
                (p.items.length ? `: ${itemList(p.items)} ${round2(p.actual)} of ${round2(p.max)} /min` : ''),
        ];
    case 'overCapacity':
        return [
            `${linkTitle(p.link)} to ${nodeTitle(p.link.target)}`,
            `Over capacity: ${itemList(p.items)} ${round2(p.actual)} of ${round2(p.max)} /min`,
        ];
    case 'unconnected':
        return [name, 'Not connected'];
    case 'noInput':
        return [name, 'Nothing goes in'];
    case 'noOutput':
        return [name, 'Output goes nowhere'];
    case 'sinkEmpty':
        return [name, 'Receives nothing'];
    default:
        return [name, ''];
    }
};

const problems = computed(() =>
    summary.value.problems.map((p) => {
        const [title, detail] = describe(p);
        const status = constants.status[p.status];
        return {
            ...p,
            title,
            detail,
            color: status.color,
            glyph: status.glyph,
            statusLabel: status.label,
        };
    }),
);

const subtitle = computed(() => {
    if (isEmpty.value) return 'Nothing placed yet';
    const count = summary.value.machineCount;
    const n = problems.value.length;
    return `${count} machine${count === 1 ? '' : 's'} · ${n ? `${n} problem${n === 1 ? '' : 's'}` : 'no problems'}`;
});

function show(problem) {
    if (problem.link) {
        engine.selectLink(problem.link);
        engine.centerOnLink(problem.link);
        return;
    }
    const node = nodeById(problem.nodeId);
    if (!node) return;
    engine.selectNode(node);
    engine.centerOn(node.id);
}
</script>

<template>
    <InspectorHeader
        title="Factory"
        :subtitle="subtitle"
        icon="mdi-factory"
    />

    <div
        v-if="isEmpty"
        class="pa-4 text-body-2 text-medium-emphasis"
    >
        Add machines from the palette. This panel then sums up what the factory makes,
        what it needs and what's wrong.
    </div>

    <div
        v-else
        class="inspector-body"
    >
        <section aria-labelledby="summary-problems">
            <h3
                id="summary-problems"
                class="section-title text-overline text-medium-emphasis"
            >
                Problems ({{ problems.length }})
            </h3>
            <div
                v-if="!problems.length"
                class="text-body-2 d-flex align-center ga-2"
            >
                <span
                    class="glyph"
                    :style="{ color: constants.status.ok.color }"
                    aria-hidden="true"
                >{{ constants.status.ok.glyph }}</span>
                Every machine gets what it needs.
            </div>
            <v-list
                v-else
                density="compact"
                class="pa-0 problem-list"
            >
                <v-list-item
                    v-for="p in problems"
                    :key="p.key"
                    class="px-1 problem"
                    :title="p.title"
                    :subtitle="p.detail"
                    :aria-label="`${p.title}: ${p.detail}. Show on canvas`"
                    @click="show(p)"
                >
                    <template #prepend>
                        <span
                            class="glyph mr-2"
                            :style="{ color: p.color }"
                            :title="p.statusLabel"
                            aria-hidden="true"
                        >
                            <template v-if="p.glyph">{{ p.glyph }}</template>
                            <v-icon
                                v-else
                                icon="mdi-link-variant-off"
                                size="16"
                            />
                        </span>
                    </template>
                    <template #append>
                        <v-icon
                            icon="mdi-crosshairs-gps"
                            size="16"
                            class="text-medium-emphasis"
                        />
                    </template>
                </v-list-item>
            </v-list>
        </section>

        <section aria-labelledby="summary-outputs">
            <h3
                id="summary-outputs"
                class="section-title text-overline text-medium-emphasis"
            >
                Outputs
            </h3>
            <div
                v-if="!outputs.length"
                class="text-body-2 text-medium-emphasis"
            >
                Nothing leaves the factory yet.
            </div>
            <div
                v-for="row in outputs"
                :key="row.id"
                class="rate-row"
            >
                <ItemIcon
                    :src="row.icon"
                    :alt="row.name"
                    :size="24"
                />
                <span class="row-name text-body-2">{{ row.name }}</span>
                <span class="numbers text-body-2"><strong>{{ row.rate }}</strong> /min</span>
            </div>
        </section>

        <section aria-labelledby="summary-inputs">
            <h3
                id="summary-inputs"
                class="section-title text-overline text-medium-emphasis"
            >
                Inputs
            </h3>
            <div
                v-if="!inputs.length"
                class="text-body-2 text-medium-emphasis"
            >
                No miners or sources connected.
            </div>
            <div
                v-for="row in inputs"
                :key="row.id"
                class="rate-row"
            >
                <ItemIcon
                    :src="row.icon"
                    :alt="row.name"
                    :size="24"
                />
                <span class="row-name text-body-2">
                    {{ row.name }}
                    <span
                        v-if="row.partlyUsed"
                        class="d-block text-caption text-medium-emphasis numbers"
                    >{{ row.used }} /min used</span>
                </span>
                <span class="numbers text-body-2"><strong>{{ row.rate }}</strong> /min</span>
            </div>
        </section>

        <section aria-labelledby="summary-machines">
            <h3
                id="summary-machines"
                class="section-title text-overline text-medium-emphasis"
            >
                Machines
            </h3>
            <div
                v-for="row in machines"
                :key="row.key"
                class="rate-row"
            >
                <ItemIcon
                    :src="row.icon"
                    :alt="row.name"
                    :size="24"
                />
                <span class="row-name text-body-2">{{ row.name }}</span>
                <span class="numbers text-body-2">× {{ row.count }}</span>
            </div>
        </section>

        <p class="text-caption text-medium-emphasis mt-4">
            Select a machine or belt to edit it. Shift-drag on empty canvas, or Ctrl+click machines, to select several.
        </p>
    </div>
</template>

<style scoped>
section + section {
    margin-top: 12px;
}
.section-title {
    line-height: 2rem;
}
.rate-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
}
.row-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.numbers {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.glyph {
    display: inline-flex;
    justify-content: center;
    width: 16px;
    font-size: 14px;
    font-weight: 700;
}
.problem :deep(.v-list-item-subtitle) {
    -webkit-line-clamp: 2;
    line-clamp: 2;
}
</style>
