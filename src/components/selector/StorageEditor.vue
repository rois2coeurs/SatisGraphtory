<script setup>
import { computed, ref, watch } from 'vue';
import { isFluidItem } from '../../graph/fluidItems';
import { rowById } from '../../graph/tableIndex';
import { round2 } from '../../graph/util';
import {
    DEFAULT_STORAGE_RATE,
    STORAGE_MODE_SINK,
    STORAGE_MODE_SOURCE,
} from '../../graph/storage';
import ItemIcon from '../common/ItemIcon.vue';
import { useEngine } from '../../composables/useEngine';
import { useDebouncedPatch } from '../../composables/useDebouncedPatch';
import { useDatabaseStore } from '../../stores/database';

// Mode (sink / source), item and rate of a storage node.
const props = defineProps({
    node: { type: Object, required: true },
    // items offered in the item picker
    items: { type: Array, required: true },
});

const engine = useEngine();
const db = useDatabaseStore();

const storageMode = ref(STORAGE_MODE_SINK);
const storageItem = ref(null);
const storageRate = ref(DEFAULT_STORAGE_RATE);

// Show the node's storage config (when selected, or changed elsewhere, e.g.
// from the context menu); a field being typed in isn't rewritten with its
// own value, nor by the live analysis while the edit is pending.
const queueStorage = useDebouncedPatch(applyStorage);

watch(() => [props.node, engine.state.revision], ([node], [previousNode] = []) => {
    const storage = node.storage;
    if (!storage) return;
    const fresh = node !== previousNode;
    if (!fresh && queueStorage.pending(node)) return;
    storageMode.value = storage.mode;
    storageItem.value = storage.itemId;
    if (fresh || Number(storageRate.value) !== storage.rate) storageRate.value = storage.rate;
}, { immediate: true });

const storageItemEntity = computed(() => {
    if (storageItem.value == null) return null;
    return rowById(db.tables.item, storageItem.value) || null;
});

const storageIsFluid = computed(() => isFluidItem(storageItemEntity.value));

// total items/min flowing into a sink storage, from the live analysis
const storageInflow = computed(() => {
    engine.state.revision;
    const perMinute = props.node.itemsPerMinute || {};
    return round2(Object.values(perMinute).reduce((sum, value) => sum + (value || 0), 0));
});

function applyStorage(node, patch) {
    if (!node.storage) return;
    engine.setStorageConfig(node, patch);
}

function handleStorageModeChange(value) {
    if (!value || value === props.node.storage.mode) return;
    applyStorage(props.node, { mode: value });
}

function handleStorageItemChange(value) {
    applyStorage(props.node, { itemId: value ?? null });
}

function handleStorageRateChange(value) {
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate < 0) return;
    queueStorage(props.node, { rate });
}
</script>

<template>
    <div class="storage-section">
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
            :items="items"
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
</template>

<style scoped>
.storage-section {
  margin-top: 4px;
}
</style>
