<script setup>
/* eslint-disable vue/no-mutating-props */
import { computed, ref, watch } from 'vue';
import { downgrade_node_tier, tierLabelElement, updateNodeTierExternal, upgrade_node_tier } from '../graph/nodeActions';
import { isFluidItem } from '../graph/fluidItems';
import { isContainer, isLogisticOrContainer } from '../graph/nodeKinds';
import { rowById } from '../graph/tableIndex';
import { round2 } from '../graph/util';
import constants from '../graph/constants';
import {
    DEFAULT_STORAGE_RATE,
    STORAGE_MODE_SINK,
    STORAGE_MODE_SOURCE,
    isStorageNode,
} from '../graph/storage';
import ItemIcon from './common/ItemIcon.vue';
import { useEngine } from '../composables/useEngine';
import { useDatabaseStore } from '../stores/database';

const engine = useEngine();
const db = useDatabaseStore();

// The selected node, else the selected path (link), else null.
const selectedNode = computed(() => engine.state.selectedNode || null);
const selected = computed(() => selectedNode.value || engine.state.selectedPath || null);
const items = computed(() => db.tables.item);
const props = { get selected() { return selected.value; }, get items() { return items.value; }, engine };

const bump = ref(0);
const forceUpdate = () => { bump.value += 1; };

const sortedItems = computed(() => {
    const list = props.items.filter(item => !item.hidden).slice();
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
});

const sliderValue = ref(100);
const quantity = ref(0);
const time = ref(1);
const selectedSource = ref([]);
const storageMode = ref(STORAGE_MODE_SINK);
const storageItem = ref(null);
const storageRate = ref(DEFAULT_STORAGE_RATE);

watch(selected, (selected) => {
    if (!selected) return;
    if (selected.storage) {
        storageMode.value = selected.storage.mode;
        storageItem.value = selected.storage.itemId;
        storageRate.value = selected.storage.rate;
    }
    sliderValue.value = selected.overclock ?? 100;
    quantity.value = selected.quantityPerInfinite || 0;
    time.value = selected.timePerInfinite || 1;
    selectedSource.value = selected.allowedOut ? [...selected.allowedOut] : [];
    forceUpdate();
}, { immediate: true });

function debounce(fn, wait) {
    let timeout;
    return (...args) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => fn(...args), wait);
    };
}

const debouncedUpdateGraph = debounce(() => props.engine.updateGraphHelper(), 200);

function update() {
    const selected = props.selected;
    // the tier may have been changed in place (upgrade/downgrade below)
    updateNodeTierExternal(tierLabelElement(props.engine, selected));
    if (selected.machine) {
        props.engine.setOverclock(selected, sliderValue.value);
    } else {
        props.engine.markChanged();
    }
}

const debouncedUpdate = debounce(update, 200);

const hasUpgradeTypes = computed(() => {
    bump.value;
    return props.selected.upgradeTypes.length > 1;
});

const instanceName = computed(() => {
    bump.value;
    return props.selected.instance ? props.selected.instance.name : '';
});

function upgrade() {
    if (!upgrade_node_tier(props.selected)) return;
    update();
    forceUpdate();
}

function downgrade() {
    if (!downgrade_node_tier(props.selected)) return;
    update();
    forceUpdate();
}

function onOverclockChange() {
    debouncedUpdate();
}

const shouldShowOverclock = computed(() => {
    bump.value;
    const selected = props.selected;
    return !!selectedNode.value && selected.machine && !isLogisticOrContainer(selected);
});

const recipeInfo = computed(() => {
    bump.value;
    const selected = props.selected;
    if (!shouldShowOverclock.value || !selected.data) return null;

    if (selected.data.node) {
        const purity = (selected.data.recipe.purities || []).find(p => p.name === selected.data.purity);
        if (!purity) return null;
        return {
            time: 60,
            outputs: [{ item: selected.data.recipe.item, quantityPerCycle: purity.quantity }],
            inputs: [],
        };
    }

    const recipe = selected.data.recipe;
    if (!recipe || recipe.quantity == null || !recipe.time) return null;
    return {
        time: recipe.time,
        outputs: [
            { item: recipe.item, quantityPerCycle: recipe.quantity },
            ...(recipe.byproducts || []).map(b => ({ item: b.item, quantityPerCycle: b.quantity })),
        ],
        inputs: (recipe.inputs || []).map(inp => ({ item: inp.item, quantityPerCycle: inp.quantity })),
    };
});

function baseRatePerMinute(quantityPerCycle, cycleTime) {
    const speed = (props.selected.instance && props.selected.instance.speed) || 100;
    return (quantityPerCycle / cycleTime) * 60 * (speed / 100);
}

function rateAtCurrentOverclock(quantityPerCycle, cycleTime) {
    return baseRatePerMinute(quantityPerCycle, cycleTime) * (sliderValue.value / 100);
}

function setOverclockFromRate(quantityPerCycle, cycleTime, desiredRate) {
    const base = baseRatePerMinute(quantityPerCycle, cycleTime);
    if (!base) return;
    const overclock = (desiredRate / base) * 100;
    sliderValue.value = round2(Math.min(constants.maxOverclock, Math.max(constants.minOverclock, overclock)));
    debouncedUpdate();
}

const outputRates = computed(() => {
    const info = recipeInfo.value;
    if (!info) return [];
    return info.outputs.map(out => ({
        item: out.item,
        quantityPerCycle: out.quantityPerCycle,
        rate: round2(rateAtCurrentOverclock(out.quantityPerCycle, info.time)),
    }));
});

function handleOutputRateChange(outputRow, value) {
    const info = recipeInfo.value;
    if (!info) return;
    setOverclockFromRate(outputRow.quantityPerCycle, info.time, Number(value) || 0);
}

const inputRates = computed(() => {
    const info = recipeInfo.value;
    if (!info) return [];
    return info.inputs.map(inp => ({
        item: inp.item,
        quantityPerCycle: inp.quantityPerCycle,
        rate: round2(rateAtCurrentOverclock(inp.quantityPerCycle, info.time)),
    }));
});

function handleInputRateChange(inputRow, value) {
    const info = recipeInfo.value;
    if (!info) return;
    setOverclockFromRate(inputRow.quantityPerCycle, info.time, Number(value) || 0);
}

const isStorage = computed(() => {
    bump.value;
    return isStorageNode(props.selected);
});

const storageItemEntity = computed(() => {
    bump.value;
    if (storageItem.value == null) return null;
    return rowById(props.items, storageItem.value) || null;
});

const storageIsFluid = computed(() => isFluidItem(storageItemEntity.value));

// total items/min flowing into a sink storage, as computed by the last
// "Analyze" run
const storageInflow = computed(() => {
    bump.value;
    const perMinute = props.selected.itemsPerMinute || {};
    return round2(Object.values(perMinute).reduce((sum, value) => sum + (value || 0), 0));
});

function applyStorage(patch) {
    if (!props.engine || !props.selected.storage) return;
    props.engine.setStorageConfig(props.selected, patch);
    forceUpdate();
}

function handleStorageModeChange(value) {
    if (!value || value === props.selected.storage.mode) return;
    applyStorage({ mode: value });
}

function handleStorageItemChange(value) {
    applyStorage({ itemId: value ?? null });
}

const debouncedStorageRate = debounce((value) => applyStorage({ rate: value }), 200);

function handleStorageRateChange(value) {
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate < 0) return;
    debouncedStorageRate(rate);
}

const infiniteSourceEligible = computed(() => {
    bump.value;
    const selected = props.selected;
    if (isStorageNode(selected)) return false;
    return (isContainer(selected) && selected.open_in_slots === 1)
        || (selected.infiniteSource && selected.open_in_slots === 0);
});

const hasInfiniteSource = computed(() => {
    bump.value;
    return !!(props.selected.machine && props.selected.infiniteSource && !isStorageNode(props.selected));
});

const shouldShowAnything = computed(() => (
    infiniteSourceEligible.value || hasUpgradeTypes.value || shouldShowOverclock.value || hasInfiniteSource.value
    || isStorage.value
));

function updateContained() {
    const selected = props.selected;
    selected.containedItems = (selected.allowedOut || []).map(id => rowById(props.items, id));
}

function handleInfiniteSourceToggle(value) {
    const selected = props.selected;
    if (value) {
        selected.open_in_slots = 0;
        selected.allowedInClobbered = selected.allowedIn;
        selected.allowedIn = [];
        selected.infiniteSource = true;
        updateContained();
    } else {
        selected.open_in_slots = 1;
        delete selected.infiniteSource;
        delete selected.quantityPerInfinite;
        delete selected.timePerInfinite;
        selected.allowedIn = selected.allowedInClobbered;
    }
    forceUpdate();
    debouncedUpdateGraph();
}

function handleSourceChange(value) {
    props.selected.allowedOut = value;
    updateContained();
    debouncedUpdateGraph();
}

function handleQuantityChange(value) {
    props.selected.quantityPerInfinite = parseInt(value, 10) || 0;
    debouncedUpdateGraph();
}

function handleTimeChange(value) {
    props.selected.timePerInfinite = parseInt(value, 10) || 1;
    debouncedUpdateGraph();
}
</script>

<template>
    <v-card
        v-if="selected && shouldShowAnything"
        class="selector-panel"
        elevation="8"
    >
        <div
            v-if="hasUpgradeTypes || shouldShowOverclock"
            class="selector-header"
        >
            <div
                v-if="hasUpgradeTypes"
                class="d-flex align-center"
            >
                <v-btn
                    icon
                    size="small"
                    color="secondary"
                    variant="text"
                    @click="downgrade"
                >
                    <v-icon>mdi-chevron-down</v-icon>
                </v-btn>
                <span class="font-weight-medium">{{ instanceName }}</span>
                <v-btn
                    icon
                    size="small"
                    color="primary"
                    variant="text"
                    @click="upgrade"
                >
                    <v-icon>mdi-chevron-up</v-icon>
                </v-btn>
            </div>
            <div
                v-else
                class="font-weight-medium"
            >
                {{ instanceName }}
            </div>
        </div>

        <v-card-text>
            <template v-if="shouldShowOverclock">
                <div class="d-flex align-center ga-3 mb-1">
                    <v-icon color="secondary">
                        mdi-speedometer
                    </v-icon>
                    <v-slider
                        v-model="sliderValue"
                        :min="constants.minOverclock"
                        :max="constants.maxOverclock"
                        :step="1"
                        thumb-label
                        hide-details
                        class="flex-grow-1"
                        @update:model-value="onOverclockChange"
                    />
                    <v-text-field
                        v-model.number="sliderValue"
                        type="number"
                        suffix="%"
                        density="compact"
                        hide-details
                        class="overclock-input"
                        @update:model-value="onOverclockChange"
                    />
                </div>

                <div
                    v-if="recipeInfo"
                    class="throughput-section"
                >
                    <div class="text-overline text-medium-emphasis">
                        Throughput
                    </div>

                    <div
                        v-for="(row, index) in outputRates"
                        :key="row.item.id"
                        class="throughput-row output-row"
                    >
                        <ItemIcon
                            :src="row.item.icon"
                            :alt="row.item.name"
                            :size="24"
                        />
                        <span class="throughput-name">
                            {{ row.item.name }}
                            <span
                                v-if="index > 0"
                                class="text-caption text-medium-emphasis"
                            >(byproduct)</span>
                        </span>
                        <v-icon
                            size="small"
                            color="success"
                        >
                            mdi-arrow-right-bold
                        </v-icon>
                        <v-text-field
                            :model-value="row.rate"
                            type="number"
                            suffix="/min"
                            density="compact"
                            hide-details
                            class="throughput-field"
                            @update:model-value="value => handleOutputRateChange(row, value)"
                        />
                    </div>

                    <div
                        v-for="row in inputRates"
                        :key="row.item.id"
                        class="throughput-row"
                    >
                        <ItemIcon
                            :src="row.item.icon"
                            :alt="row.item.name"
                            :size="24"
                        />
                        <span class="throughput-name">{{ row.item.name }}</span>
                        <v-icon
                            size="small"
                            color="grey"
                        >
                            mdi-arrow-left-bold
                        </v-icon>
                        <v-text-field
                            :model-value="row.rate"
                            type="number"
                            suffix="/min"
                            density="compact"
                            hide-details
                            class="throughput-field"
                            @update:model-value="value => handleInputRateChange(row, value)"
                        />
                    </div>

                    <div class="text-caption text-medium-emphasis mt-1">
                        Overclock and every rate above are linked - changing one recalculates the rest.
                    </div>
                </div>
            </template>

            <div
                v-if="isStorage"
                class="storage-section"
            >
                <div class="text-overline text-medium-emphasis">
                    Storage
                </div>
                <v-btn-toggle
                    v-model="storageMode"
                    mandatory
                    density="compact"
                    color="primary"
                    variant="outlined"
                    divided
                    class="mb-3"
                    @update:model-value="handleStorageModeChange"
                >
                    <v-btn :value="STORAGE_MODE_SINK">
                        <v-icon start>
                            mdi-tray-arrow-down
                        </v-icon>
                        Sink
                    </v-btn>
                    <v-btn :value="STORAGE_MODE_SOURCE">
                        <v-icon start>
                            mdi-tray-arrow-up
                        </v-icon>
                        Source
                    </v-btn>
                </v-btn-toggle>

                <v-autocomplete
                    v-model="storageItem"
                    :items="sortedItems"
                    item-title="name"
                    item-value="id"
                    :label="storageMode === STORAGE_MODE_SOURCE ? 'Item' : 'Item (any if empty)'"
                    :clearable="storageMode === STORAGE_MODE_SINK"
                    density="compact"
                    hide-details
                    class="mb-3"
                    @update:model-value="handleStorageItemChange"
                >
                    <template #prepend-inner>
                        <ItemIcon
                            v-if="storageItemEntity"
                            :src="storageItemEntity.icon"
                            :alt="storageItemEntity.name"
                        />
                    </template>
                    <template #item="{ props: itemProps, item }">
                        <v-list-item v-bind="itemProps">
                            <template #prepend>
                                <ItemIcon
                                    :src="item.raw.icon"
                                    :alt="item.raw.name"
                                />
                            </template>
                        </v-list-item>
                    </template>
                </v-autocomplete>

                <v-text-field
                    v-if="storageMode === STORAGE_MODE_SOURCE"
                    v-model.number="storageRate"
                    type="number"
                    label="Output rate"
                    suffix="/min"
                    min="0"
                    density="compact"
                    hide-details
                    @update:model-value="handleStorageRateChange"
                />
                <div
                    v-else
                    class="d-flex align-center ga-2"
                >
                    <v-icon
                        size="small"
                        color="success"
                    >
                        mdi-arrow-right-bold
                    </v-icon>
                    <span>Incoming: <strong>{{ storageInflow }}</strong> /min</span>
                </div>

                <div class="text-caption text-medium-emphasis mt-2">
                    <template v-if="storageMode === STORAGE_MODE_SOURCE">
                        Emits the chosen item at a fixed rate; it has no inputs.
                    </template>
                    <template v-else>
                        Collects one item type; it has no outputs. Click Analyze to refresh the incoming rate.
                    </template>
                    <template v-if="storageIsFluid">
                        Fluid item: connects with pipes (fluid buffer).
                    </template>
                </div>
            </div>

            <v-checkbox
                v-if="infiniteSourceEligible"
                :model-value="!!selected.infiniteSource"
                label="Use as Infinite Source"
                density="compact"
                hide-details
                class="mt-2"
                @update:model-value="handleInfiniteSourceToggle"
            />

            <div v-if="hasInfiniteSource">
                <v-select
                    v-model="selectedSource"
                    :items="sortedItems"
                    item-title="name"
                    item-value="id"
                    label="Contents"
                    multiple
                    chips
                    density="compact"
                    @update:model-value="handleSourceChange"
                />
                <div class="d-flex align-center ga-2">
                    <v-text-field
                        v-model.number="quantity"
                        type="number"
                        label="Quantity (each)"
                        density="compact"
                        class="source-quantity-input"
                        @update:model-value="handleQuantityChange"
                    />
                    <span>every</span>
                    <v-text-field
                        v-model.number="time"
                        type="number"
                        label="Seconds"
                        density="compact"
                        class="source-time-input"
                        @update:model-value="handleTimeChange"
                    />
                </div>
            </div>
        </v-card-text>
    </v-card>
</template>

<style scoped>
.selector-panel {
  position: absolute;
  left: 280px;
  bottom: 20px;
  min-width: 320px;
  max-width: 420px;
  z-index: 1200;
}

.selector-header {
  padding: 10px 16px;
  background: rgba(var(--v-theme-secondary), 0.12);
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.throughput-section {
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px dashed rgba(var(--v-border-color), var(--v-border-opacity));
}

.throughput-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.throughput-name {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 0.85em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.throughput-field {
  flex: 0 0 130px;
}

.throughput-field :deep(input) {
  text-align: right;
}

.storage-section {
  margin-top: 4px;
}

.output-row .throughput-name {
  font-weight: 600;
}

.overclock-input {
  max-width: 90px;
}

.source-quantity-input {
  max-width: 140px;
}

.source-time-input {
  max-width: 100px;
}
</style>
