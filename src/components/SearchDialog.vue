<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useDatabaseStore } from '../stores/database';
import { buildRecipeNodePayload, buildMinerNodePayload, buildLogisticNodePayload, buildStorageNodePayload } from '../graph/nodePayloads';
import RecipeSummary from './RecipeSummary.vue';

const props = defineProps({
    modelValue: { type: Boolean, required: true },
});
const emit = defineEmits(['update:modelValue', 'add-node']);

const db = useDatabaseStore();
const query = ref('');
const highlighted = ref(0);
const inputRef = ref(null);

const results = computed(() => {
    const q = query.value.trim().toLowerCase();
    const catalog = db.searchCatalog;
    if (!q) return catalog.slice(0, 30);
    return catalog
        .filter(entry => [entry.name, entry.sublabel, entry.keywords || '']
            .some(text => text.toLowerCase().includes(q)))
        .slice(0, 30);
});

watch(results, () => { highlighted.value = 0; });

watch(() => props.modelValue, async (open) => {
    if (open) {
        query.value = '';
        highlighted.value = 0;
        await nextTick();
        inputRef.value?.focus();
    }
});

function close() {
    emit('update:modelValue', false);
}

function addRecipe(recipe) {
    emit('add-node', buildRecipeNodePayload(recipe, db.tables));
    close();
}

function addMiner(spring, purityName) {
    emit('add-node', buildMinerNodePayload(spring, purityName, db.tables));
    close();
}

function addLogistic(node) {
    emit('add-node', buildLogisticNodePayload(node, db.tables));
    close();
}

function addStorage() {
    emit('add-node', buildStorageNodePayload(db.tables));
    close();
}

function activate(entry, purityName) {
    if (entry.kind === 'recipe') addRecipe(entry.data);
    else if (entry.kind === 'logistic') addLogistic(entry.data);
    else if (entry.kind === 'storage') addStorage();
    else if (entry.kind === 'miner') addMiner(entry.data, purityName || 'Normal');
}

function moveHighlight(delta) {
    const count = results.value.length;
    if (!count) return;
    highlighted.value = (highlighted.value + delta + count) % count;
}

function onKeydown(event) {
    if (event.key === 'ArrowDown') {
        event.preventDefault();
        moveHighlight(1);
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        moveHighlight(-1);
    } else if (event.key === 'Enter') {
        event.preventDefault();
        const entry = results.value[highlighted.value];
        if (entry) activate(entry);
    } else if (event.key === 'Escape') {
        close();
    }
}
</script>

<template>
    <v-dialog
        :model-value="modelValue"
        max-width="520"
        @update:model-value="emit('update:modelValue', $event)"
    >
        <v-card class="search-card">
            <v-text-field
                ref="inputRef"
                v-model="query"
                placeholder="Search items, machines, resources..."
                variant="solo"
                density="comfortable"
                flat
                hide-details
                autofocus
                prepend-inner-icon="mdi-magnify"
                class="search-field"
                @keydown="onKeydown"
            >
                <template #append-inner>
                    <v-btn
                        icon
                        size="small"
                        variant="text"
                        @click="close"
                    >
                        <v-icon>mdi-close</v-icon>
                    </v-btn>
                </template>
            </v-text-field>

            <v-divider />

            <v-list
                class="search-results"
                density="compact"
            >
                <div
                    v-if="!results.length"
                    class="pa-4 text-medium-emphasis text-body-2"
                >
                    No matches.
                </div>

                <v-list-item
                    v-for="(entry, index) in results"
                    :key="entry.key"
                    :active="index === highlighted"
                    @mouseenter="highlighted = index"
                >
                    <template #prepend>
                        <v-avatar
                            size="28"
                            rounded="0"
                        >
                            <v-img
                                :src="entry.icon"
                                :alt="entry.name"
                            />
                        </v-avatar>
                    </template>

                    <div
                        class="d-flex align-center"
                        style="cursor: pointer"
                        @click="activate(entry)"
                    >
                        <div class="flex-grow-1">
                            <div>
                                {{ entry.name }}
                                <span
                                    v-if="entry.kind === 'recipe' && entry.name !== entry.data.item.name"
                                    class="text-caption text-medium-emphasis"
                                >
                                    ({{ entry.data.item.name }})
                                </span>
                            </div>
                            <div class="d-flex align-center flex-wrap ga-1 text-caption text-medium-emphasis">
                                <v-avatar
                                    size="16"
                                    rounded="0"
                                >
                                    <v-img
                                        :src="entry.machineIcon"
                                        :alt="entry.sublabel"
                                    />
                                </v-avatar>
                                <span>{{ entry.sublabel }}</span>
                                <RecipeSummary
                                    v-if="entry.kind === 'recipe'"
                                    :recipe="entry.data"
                                    class="ml-1"
                                />
                            </div>
                        </div>
                    </div>

                    <template
                        v-if="entry.kind === 'miner'"
                        #append
                    >
                        <div class="d-flex ga-1">
                            <v-btn
                                v-for="purity in entry.data.purities"
                                :key="purity.id"
                                size="x-small"
                                variant="tonal"
                                @click.stop="activate(entry, purity.name)"
                            >
                                {{ purity.name.charAt(0) }}
                            </v-btn>
                        </div>
                    </template>
                </v-list-item>
            </v-list>

            <v-divider />
            <div class="search-hint text-caption text-medium-emphasis pa-2">
                <span class="key">&uarr;</span><span class="key">&darr;</span> to navigate
                <span class="key">Enter</span> to add
                <span class="key">Esc</span> to close
            </div>
        </v-card>
    </v-dialog>
</template>

<style scoped>
.search-card {
  overflow: hidden;
}
.search-field :deep(.v-field) {
  border-radius: 0;
}
.search-results {
  max-height: 360px;
  overflow-y: auto;
}
.search-results :deep(.v-list-item) {
  min-height: unset;
  padding-block: 8px;
}
.search-hint {
  display: flex;
  align-items: center;
  gap: 4px;
}
.key {
  display: inline-block;
  padding: 0 6px;
  margin-right: 4px;
  border-radius: 4px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.25);
  font-family: 'Roboto Mono', ui-monospace, monospace;
  font-size: 0.85em;
}
</style>
