<script setup>
import { computed, ref, watch } from 'vue';
import { canToggleInfiniteSource, isInfiniteSource } from '../../graph/infiniteSource';
import { useEngine } from '../../composables/useEngine';
import { useDebouncedPatch } from '../../composables/useDebouncedPatch';

// "Use as Infinite Source" toggle of a Container, and the contents /
// quantity / period of an infinite source.
const props = defineProps({
    node: { type: Object, required: true },
    // items offered in the contents picker
    items: { type: Array, required: true },
});

const engine = useEngine();

const quantity = ref(0);
const time = ref(1);
const selectedSource = ref([]);

const queueConfig = useDebouncedPatch(engine.setInfiniteSourceConfig);

// Show the node's values: all of them for a newly selected node, else only
// those that differ from what the fields mean (so a field being typed in,
// e.g. emptied, isn't rewritten when the edit lands, nor by the live
// analysis while the edit is pending).
watch(() => [props.node, engine.state.revision], ([node], [previousNode] = []) => {
    const fresh = node !== previousNode;
    if (!fresh && queueConfig.pending(node)) return;
    const nodeQuantity = node.quantityPerInfinite || 0;
    const nodeTime = node.timePerInfinite || 1;
    const nodeSource = node.allowedOut ? [...node.allowedOut] : [];
    if (fresh || (parseInt(quantity.value, 10) || 0) !== nodeQuantity) quantity.value = nodeQuantity;
    if (fresh || (parseInt(time.value, 10) || 1) !== nodeTime) time.value = nodeTime;
    if (fresh || selectedSource.value.join() !== nodeSource.join()) selectedSource.value = nodeSource;
}, { immediate: true });

const toggleable = computed(() => {
    engine.state.revision;
    return canToggleInfiniteSource(props.node);
});

const active = computed(() => {
    engine.state.revision;
    return isInfiniteSource(props.node);
});

const enabled = computed(() => {
    engine.state.revision;
    return !!props.node.infiniteSource;
});

function handleToggle(value) {
    engine.setInfiniteSource(props.node, !!value);
}

function handleSourceChange(value) {
    queueConfig(props.node, { itemIds: value });
}

function handleQuantityChange(value) {
    queueConfig(props.node, { quantity: value });
}

function handleTimeChange(value) {
    queueConfig(props.node, { time: value });
}
</script>

<template>
    <v-checkbox
        v-if="toggleable"
        :model-value="enabled"
        label="Use as Infinite Source"
        density="compact"
        hide-details
        class="mt-2"
        @update:model-value="handleToggle"
    />

    <div v-if="active">
        <v-select
            v-model="selectedSource"
            :items="items"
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
</template>

<style scoped>
.source-quantity-input {
  max-width: 140px;
}

.source-time-input {
  max-width: 100px;
}
</style>
