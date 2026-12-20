<script>
import { reactive } from 'vue';

// group key -> index of the member shown last. Module-level: selecting a
// node replaces this view with the node inspector, and the next click after
// coming back must go on to the following member.
const cursor = reactive(new Map());
</script>

<script setup>
import { computed, ref } from 'vue';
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
// analysis. Alike problems are grouped into one row; clicking a row selects
// the node or belt and centres it, and further clicks step through the
// group ("2 of 22").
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

const nodesById = computed(() => {
    engine.state.revision;
    return new Map((engine.graphData?.nodes || []).map((n) => [n.id, n]));
});
const nodeById = (id) => nodesById.value.get(id);
const pct = (efficiency) => Math.round((efficiency || 0) * 100);
// "54%", or "40–54%" over a group
const percent = (range) => {
    const low = pct(range?.min);
    const high = pct(range?.max);
    return low === high ? `${low}%` : `${low}–${high}%`;
};
const itemList = (ids) => ids.map(itemName).join(', ');
// "Iron Ingot 20.1 of 37.5 /min" (with "each" for a group whose members
// agree), or "short of Iron Ingot" when they differ
const flow = (g, short) => {
    const same = round2(g.actual?.min) === round2(g.actual?.max) && round2(g.max?.min) === round2(g.max?.max);
    if (!same) return `${short} ${itemList(g.items)}`;
    return `${itemList(g.items)} ${round2(g.actual?.min)} of ${round2(g.max?.min)} /min${g.count > 1 ? ' each' : ''}`;
};

// One line of text per problem group: [title, detail].
const describe = (g) => {
    const first = g.problems[0];
    const node = nodeById(first.nodeId);
    const name = node ? nodeTitle(node) : 'Node';
    switch (g.kind) {
    case 'missingInput':
        return [name, `No ${itemList(g.items)} coming in`];
    case 'underfed':
        return [
            name,
            `Underfed, runs at ${percent(g.efficiency)}` +
                (g.items.length ? `: ${flow(g, 'short of')}` : ''),
        ];
    case 'overCapacity':
        return [
            `${linkTitle(first.link)} to ${nodeTitle(first.link.target)}`,
            `Over capacity: ${flow(g, 'too much')}`,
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

// Rows shown before "Show all".
const ROW_LIMIT = 20;
const showAll = ref(false);

const problemCount = computed(() => summary.value.problems.length);
const groups = computed(() => summary.value.problemGroups);
const shownGroups = computed(() =>
    (showAll.value ? groups.value : groups.value.slice(0, ROW_LIMIT)).map((g) => {
        const [title, detail] = describe(g);
        const status = constants.status[g.status];
        const many = g.count > 1;
        return {
            key: g.key,
            count: g.count,
            title,
            detail,
            ariaLabel: `${many ? `${g.count} × ` : ''}${title}: ${detail}. Show ${many ? 'next ' : ''}on canvas`,
            color: status.color,
            glyph: status.glyph,
            statusLabel: status.label,
        };
    }),
);

const position = (row) => (cursor.has(row.key) ? (cursor.get(row.key) % row.count) + 1 : 0);
const countLabel = (row) => {
    const at = position(row);
    if (at) return row.count > 1 ? `${at} of ${row.count}` : '';
    return row.count > 1 ? `× ${row.count}` : '';
};

const subtitle = computed(() => {
    if (isEmpty.value) return 'Nothing placed yet';
    const count = summary.value.machineCount;
    const n = problemCount.value;
    return `${count} machine${count === 1 ? '' : 's'} · ${n ? `${n} problem${n === 1 ? '' : 's'}` : 'no problems'}`;
});

// Shows the next member of a group (looked up by key: rows are memoised,
// so their click handlers may outlive the group objects).
function showNext(key) {
    const group = groups.value.find((g) => g.key === key);
    if (!group) return;
    const next = cursor.has(key) ? (cursor.get(key) + 1) % group.count : 0;
    cursor.set(key, next);
    show(group.problems[next]);
}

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
                Problems ({{ problemCount }})
            </h3>
            <div
                v-if="!problemCount"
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
                    v-for="p in shownGroups"
                    :key="p.key"
                    v-memo="[p.title, p.detail, p.count, p.color, countLabel(p)]"
                    class="px-1 problem"
                    :subtitle="p.detail"
                    :aria-label="p.ariaLabel"
                    @click="showNext(p.key)"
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
                    <template #title>
                        {{ p.title }}
                        <span
                            v-if="countLabel(p)"
                            class="count numbers text-caption text-medium-emphasis ml-1"
                        >{{ countLabel(p) }}</span>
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
            <v-btn
                v-if="groups.length > ROW_LIMIT"
                variant="text"
                size="small"
                class="mt-1"
                @click="showAll = !showAll"
            >
                {{ showAll ? 'Show fewer' : `Show all ${groups.length}` }}
            </v-btn>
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
.count {
    white-space: nowrap;
}
.problem :deep(.v-list-item-subtitle) {
    -webkit-line-clamp: 2;
    line-clamp: 2;
}
</style>
