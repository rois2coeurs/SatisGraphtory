<script setup>
import { computed } from 'vue';
import { compareThroughput } from '../../graph/render/throughput';
import constants from '../../graph/constants';
import { rowById } from '../../graph/tableIndex';
import { round2 } from '../../graph/util';
import { useEngine } from '../../composables/useEngine';
import { useDatabaseStore } from '../../stores/database';
import ItemIcon from '../common/ItemIcon.vue';
import TierSwitcher from '../selector/TierSwitcher.vue';
import InspectorHeader from './InspectorHeader.vue';
import { linkKind, linkTitle, nodeTitle } from './labels';

// Over-capacity colour and glyph of the shared status palette (constants.js).
const OVER_CAPACITY_COLOR = constants.status.over.color;
const OVER_CAPACITY_GLYPH = constants.status.over.glyph;

// Inspector of the selected belt or pipe: its ends, what it carries
// (actual / max per minute, from the live analysis), its tier and Delete.
const props = defineProps({
    link: { type: Object, required: true },
});

const engine = useEngine();
const db = useDatabaseStore();

const header = computed(() => {
    engine.state.revision;
    const link = props.link;
    return {
        title: linkTitle(link),
        subtitle: `${nodeTitle(link.source)} → ${nodeTitle(link.target)}`,
        icon: linkKind(link) === 'Pipe' ? 'mdi-pipe' : 'mdi-transit-connection-horizontal',
    };
});

const capacity = computed(() => {
    engine.state.revision;
    return props.link.instance?.speed ?? null;
});

// One row per item the link carries, from the last analysis.
const rows = computed(() => {
    engine.state.revision;
    const throughput = props.link.itemThroughPut || {};
    return Object.keys(throughput).map((key) => {
        const value = throughput[key] || { actual: 0, max: 0 };
        const item = rowById(db.tables.item, Number(key));
        return {
            key,
            name: item ? item.name : 'Item',
            icon: item ? item.icon : undefined,
            actual: round2(value.actual),
            max: round2(value.max),
            percent: value.max > 0 ? Math.min(100, (value.actual / value.max) * 100) : 0,
            over: compareThroughput(value) > 0,
        };
    });
});

const tierCount = computed(() => props.link.upgradeTypes?.length ?? 0);

function remove() {
    engine.deleteLink(props.link);
}
</script>

<template>
    <InspectorHeader
        :title="header.title"
        :subtitle="header.subtitle"
        :icon="header.icon"
    />

    <div class="inspector-body">
        <TierSwitcher
            :target="link"
            :switchable="tierCount > 1"
        />
        <div
            v-if="capacity != null"
            class="d-flex text-body-2 mb-2"
        >
            <span class="flex-grow-1 text-medium-emphasis">Capacity</span>
            <span class="numbers">{{ capacity }} /min</span>
        </div>

        <div class="text-overline text-medium-emphasis">
            Carries
        </div>
        <div
            v-if="!rows.length"
            class="text-body-2 text-medium-emphasis"
        >
            Nothing yet: the source isn't producing anything this {{ linkKind(link).toLowerCase() }} can take.
        </div>
        <div
            v-for="row in rows"
            :key="row.key"
            class="carry-row"
        >
            <div class="d-flex align-center ga-2">
                <ItemIcon
                    :src="row.icon"
                    :alt="row.name"
                    :size="24"
                />
                <span class="flex-grow-1 text-body-2 carry-name">{{ row.name }}</span>
                <span
                    class="numbers text-body-2"
                    :title="`${row.actual} of ${row.max} per minute`"
                >
                    <strong>{{ row.actual }}</strong> / {{ row.max }} /min
                </span>
            </div>
            <v-progress-linear
                :model-value="row.percent"
                :color="row.over ? OVER_CAPACITY_COLOR : 'secondary'"
                height="6"
                rounded
                class="mt-1"
            />
            <div
                v-if="row.over"
                class="text-caption mt-1"
                :style="{ color: OVER_CAPACITY_COLOR }"
            >
                {{ OVER_CAPACITY_GLYPH }} Over capacity: needs a faster {{ linkKind(link).toLowerCase() }}.
            </div>
        </div>
    </div>

    <div class="inspector-actions">
        <v-spacer />
        <v-btn
            variant="tonal"
            color="error"
            prepend-icon="mdi-delete"
            @click="remove"
        >
            Delete {{ linkKind(link).toLowerCase() }}
        </v-btn>
    </div>
</template>

<style scoped>
.numbers {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.carry-row {
    margin-top: 8px;
}
.carry-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
</style>
