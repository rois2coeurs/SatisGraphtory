<script setup>
import { computed, ref, watch } from 'vue';
import constants from '../../graph/constants';
import { adjacentTier } from '../../graph/nodeActions';
import { isLogisticOrContainer } from '../../graph/nodeKinds';
import { round2 } from '../../graph/util';
import { useEngine } from '../../composables/useEngine';
import { useSchematicsStore } from '../../stores/schematics';
import ItemIcon from '../common/ItemIcon.vue';
import InspectorHeader from './InspectorHeader.vue';
import { machineIcon, machineName } from './labels';

// Inspector of several selected nodes: how many of each machine, and bulk
// edits (overclock, tier, Duplicate, Delete). Each bulk edit is one
// engine.batch(), so one undo step.
const engine = useEngine();
const schematics = useSchematicsStore();

const nodes = computed(() => {
    engine.state.revision;
    engine.state.selectionVersion;
    return [...engine.selection];
});

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// [{ name, icon, count }] per machine type, most common first.
const breakdown = computed(() => {
    const groups = new Map();
    nodes.value.forEach((node) => {
        const name = machineName(node);
        const group = groups.get(name) || { name, icon: machineIcon(node), count: 0 };
        group.count += 1;
        groups.set(name, group);
    });
    return [...groups.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
});

// Nodes with an overclock (what the single-node view shows a slider for).
const producers = computed(() => nodes.value.filter(node => !!node.machine && !isLogisticOrContainer(node)));
const upgradable = computed(() => nodes.value.filter(node => adjacentTier(node, 1)));
const downgradable = computed(() => nodes.value.filter(node => adjacentTier(node, -1)));

// Overclock field: the producers' overclock when they share one, else 100.
const overclock = ref(100);
const sharedOverclock = computed(() => {
    // at most 2 decimals: saved overclocks can be 7.000000000000001
    const values = new Set(producers.value.map(node => round2(node.overclock ?? 100)));
    return values.size === 1 ? [...values][0] : null;
});
watch(() => engine.state.selectionVersion, () => {
    overclock.value = sharedOverclock.value ?? 100;
}, { immediate: true });

const overclockValid = computed(() => {
    const value = Number(overclock.value);
    return overclock.value !== '' && Number.isFinite(value) &&
        value >= constants.minOverclock && value <= constants.maxOverclock;
});
const overclockRule = () => overclockValid.value ||
    `${constants.minOverclock}–${constants.maxOverclock}%`;

// Toast for a bulk edit, with an Undo that only undoes that edit.
function notifyDone(text) {
    const key = engine.snapshot().key;
    schematics.notify(text, 'info', {
        text: 'Undo',
        onClick: () => {
            engine.flushChanges();
            if (engine.snapshot().key !== key) {
                schematics.notify('The graph changed since: use Undo (Ctrl+Z) step by step.', 'warning');
                return;
            }
            engine.undo();
        },
    });
}

function applyOverclock() {
    if (!overclockValid.value || !producers.value.length) return;
    const value = Number(overclock.value);
    const targets = producers.value;
    engine.batch(() => targets.forEach(node => engine.setOverclock(node, value)));
    notifyDone(`Overclock set to ${value}% on ${plural(targets.length, 'machine')}.`);
}

// step: +1 up, -1 down
function changeTier(step) {
    const targets = step > 0 ? upgradable.value : downgradable.value;
    if (!targets.length) return;
    const skipped = nodes.value.length - targets.length;
    engine.batch(() => targets.forEach((node) => {
        const instance = adjacentTier(node, step);
        if (instance) engine.setNodeTier(node, instance);
    }));
    const done = `${step > 0 ? 'Upgraded' : 'Downgraded'} ${plural(targets.length, 'node')}`;
    const rest = skipped ? `; ${skipped} already at the ${step > 0 ? 'highest' : 'lowest'} tier` : '';
    notifyDone(`${done}${rest}.`);
}

function duplicate() {
    const count = nodes.value.length;
    engine.batch(() => engine.duplicateSelection());
    notifyDone(`Duplicated ${plural(count, 'node')}; the copies are selected.`);
}

function remove() {
    const targets = nodes.value;
    engine.batch(() => targets.forEach(node => engine.deleteNode(node)));
    notifyDone(`Deleted ${plural(targets.length, 'node')}.`);
}

const tierUpTip = computed(() => (upgradable.value.length
    ? `Raise ${plural(upgradable.value.length, 'node')} one tier`
    : 'No selected node has a higher tier'));
const tierDownTip = computed(() => (downgradable.value.length
    ? `Lower ${plural(downgradable.value.length, 'node')} one tier`
    : 'No selected node has a lower tier'));
</script>

<template>
    <InspectorHeader
        :title="`${nodes.length} selected`"
        :subtitle="plural(breakdown.length, 'machine type')"
        icon="mdi-select-group"
    />

    <div class="inspector-body">
        <v-list
            density="compact"
            class="breakdown py-0"
            aria-label="Selected machines"
        >
            <v-list-item
                v-for="group in breakdown"
                :key="group.name"
                class="px-0"
                min-height="32"
            >
                <template #prepend>
                    <ItemIcon
                        :src="group.icon"
                        :alt="group.name"
                        :size="24"
                        class="mr-3"
                    />
                </template>
                <v-list-item-title class="text-body-2">
                    {{ group.name }}
                </v-list-item-title>
                <template #append>
                    <span class="count text-body-2 font-weight-medium">×{{ group.count }}</span>
                </template>
            </v-list-item>
        </v-list>

        <div class="text-overline text-medium-emphasis mt-3">
            Overclock
        </div>
        <template v-if="producers.length">
            <div class="d-flex align-start ga-2">
                <v-text-field
                    v-model.number="overclock"
                    type="number"
                    suffix="%"
                    density="compact"
                    :min="constants.minOverclock"
                    :max="constants.maxOverclock"
                    :rules="[overclockRule]"
                    :placeholder="sharedOverclock == null ? 'mixed' : undefined"
                    aria-label="Overclock for the selected machines"
                    class="overclock-input"
                    @keydown.enter="applyOverclock"
                />
                <v-btn
                    variant="tonal"
                    :disabled="!overclockValid"
                    class="mt-1"
                    @click="applyOverclock"
                >
                    Set on {{ plural(producers.length, 'machine') }}
                </v-btn>
            </div>
            <div
                v-if="sharedOverclock == null"
                class="text-caption text-medium-emphasis"
            >
                The selected machines run at different overclocks.
            </div>
        </template>
        <div
            v-else
            class="text-body-2 text-medium-emphasis"
        >
            None of the selected nodes has an overclock.
        </div>

        <div class="text-overline text-medium-emphasis mt-3">
            Tier
        </div>
        <div class="d-flex ga-2">
            <span
                v-tooltip:bottom="tierDownTip"
                class="flex-1-1"
            >
                <v-btn
                    block
                    variant="tonal"
                    prepend-icon="mdi-chevron-down"
                    :disabled="!downgradable.length"
                    @click="changeTier(-1)"
                >
                    Tier down
                </v-btn>
            </span>
            <span
                v-tooltip:bottom="tierUpTip"
                class="flex-1-1"
            >
                <v-btn
                    block
                    variant="tonal"
                    color="primary"
                    prepend-icon="mdi-chevron-up"
                    :disabled="!upgradable.length"
                    @click="changeTier(1)"
                >
                    Tier up
                </v-btn>
            </span>
        </div>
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
            Delete {{ nodes.length }}
        </v-btn>
    </div>
</template>

<style scoped>
.breakdown {
    background: transparent;
}
.count {
    font-variant-numeric: tabular-nums;
}
.overclock-input {
    max-width: 120px;
}
</style>
