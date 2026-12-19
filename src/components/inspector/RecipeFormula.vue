<script setup>
import { computed } from 'vue';
import { round2 } from '../../graph/util';
import ItemIcon from '../common/ItemIcon.vue';
import { baseRatePerMinute } from '../selector/recipeRates';

// "[icon] 30 + [icon] 15 → [icon] 20 /min": a node's recipe per minute on
// its current tier at 100% overclock. `info` comes from recipeInfo().
const props = defineProps({
    node: { type: Object, required: true },
    info: { type: Object, required: true },
});

const rows = (list) => list.map(row => ({
    item: row.item,
    rate: round2(baseRatePerMinute(props.node, props.info, row.quantityPerCycle)),
}));
const inputs = computed(() => rows(props.info.inputs));
const outputs = computed(() => rows(props.info.outputs));
const describe = (list) => list.map(row => `${row.rate} ${row.item.name}`).join(' + ');
const label = computed(() => {
    const made = describe(outputs.value);
    return inputs.value.length ? `${describe(inputs.value)} make ${made} per minute` : `${made} per minute`;
});
</script>

<template>
    <div
        class="recipe-formula"
        role="img"
        :aria-label="label"
        :title="label"
    >
        <template
            v-for="(row, index) in inputs"
            :key="'in' + row.item.id"
        >
            <span
                v-if="index > 0"
                class="op"
            >+</span>
            <span class="term">
                <ItemIcon
                    :src="row.item.icon"
                    :alt="row.item.name"
                    :size="20"
                />
                <span class="qty">{{ row.rate }}</span>
            </span>
        </template>
        <v-icon
            size="16"
            class="op"
        >
            mdi-arrow-right
        </v-icon>
        <template
            v-for="(row, index) in outputs"
            :key="'out' + row.item.id"
        >
            <span
                v-if="index > 0"
                class="op"
            >+</span>
            <span class="term">
                <ItemIcon
                    :src="row.item.icon"
                    :alt="row.item.name"
                    :size="20"
                />
                <span class="qty">{{ row.rate }}</span>
            </span>
        </template>
        <span class="unit">/min</span>
    </div>
</template>

<style scoped>
.recipe-formula {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 4px;
    margin-top: 4px;
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
}
.term {
    display: inline-flex;
    align-items: center;
    gap: 2px;
}
.op,
.unit {
    opacity: 0.65;
}
</style>
