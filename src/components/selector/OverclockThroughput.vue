<script setup>
import { computed, ref, watch } from 'vue';
import { round2 } from '../../graph/util';
import constants from '../../graph/constants';
import ItemIcon from '../common/ItemIcon.vue';
import { useEngine } from '../../composables/useEngine';
import { useDebouncedPatch } from '../../composables/useDebouncedPatch';

// Overclock slider of a machine node, with the per-minute rate of each of
// its outputs / inputs; editing a rate sets the overclock that gives it.
const props = defineProps({
    node: { type: Object, required: true },
});

const engine = useEngine();

const sliderValue = ref(100);

// Show the node's overclock (when selected, or changed elsewhere, e.g. by
// mouse wheel); a field being typed in isn't rewritten with its own value.
watch(() => [props.node, engine.state.revision], ([node], [previousNode] = []) => {
    const overclock = node.overclock ?? 100;
    if (node !== previousNode || Number(sliderValue.value) !== overclock) sliderValue.value = overclock;
}, { immediate: true });

const queueOverclock = useDebouncedPatch((node, { overclock }) => engine.setOverclock(node, overclock));

function onOverclockChange() {
    queueOverclock(props.node, { overclock: sliderValue.value });
}

// { time, outputs, inputs } of the node's recipe (rows of { item,
// quantityPerCycle }), or null when it has none.
const recipeInfo = computed(() => {
    engine.state.revision;
    const data = props.node.data;
    if (!data) return null;

    if (data.node) {
        const purity = (data.recipe.purities || []).find(p => p.name === data.purity);
        if (!purity) return null;
        return {
            time: 60,
            outputs: [{ item: data.recipe.item, quantityPerCycle: purity.quantity }],
            inputs: [],
        };
    }

    const recipe = data.recipe;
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

// Items per minute of `quantityPerCycle` at 100% overclock.
function baseRatePerMinute(quantityPerCycle) {
    const info = recipeInfo.value;
    const speed = (props.node.instance && props.node.instance.speed) || 100;
    return (quantityPerCycle / info.time) * 60 * (speed / 100);
}

const withRates = rows => rows.map(row => ({
    ...row,
    rate: round2(baseRatePerMinute(row.quantityPerCycle) * (sliderValue.value / 100)),
}));

const outputRates = computed(() => (recipeInfo.value ? withRates(recipeInfo.value.outputs) : []));
const inputRates = computed(() => (recipeInfo.value ? withRates(recipeInfo.value.inputs) : []));

function handleRateChange(row, value) {
    if (!recipeInfo.value) return;
    const base = baseRatePerMinute(row.quantityPerCycle);
    if (!base) return;
    const overclock = ((Number(value) || 0) / base) * 100;
    sliderValue.value = round2(Math.min(constants.maxOverclock, Math.max(constants.minOverclock, overclock)));
    onOverclockChange();
}
</script>

<template>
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
                @update:model-value="value => handleRateChange(row, value)"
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
                @update:model-value="value => handleRateChange(row, value)"
            />
        </div>

        <div class="text-caption text-medium-emphasis mt-1">
            Overclock and every rate above are linked - changing one recalculates the rest.
        </div>
    </div>
</template>

<style scoped>
.overclock-input {
  max-width: 90px;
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

.output-row .throughput-name {
  font-weight: 600;
}

.throughput-field {
  flex: 0 0 130px;
}

.throughput-field :deep(input) {
  text-align: right;
}
</style>
