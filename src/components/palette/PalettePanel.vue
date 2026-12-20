<script setup>
import { computed, ref } from 'vue';
import { useDatabaseStore } from '../../stores/database';
import { useAddNode } from '../../composables/useAddNode';
import MachineList from './MachineList.vue';
import ResourceNodeList from './ResourceNodeList.vue';
import PaletteEntry from './PaletteEntry.vue';
import { filterCatalog } from './paletteFilter';

// Content of the left palette drawer: a filter field, then either the
// matches as a flat list (while something is typed) or the grouped lists.
const db = useDatabaseStore();
const query = ref('');
const filtering = computed(() => !!(query.value || '').trim());
const result = computed(() => filterCatalog(db.searchCatalog, query.value || ''));

const { addRecipe, addMiner, addLogistic, addStorage } = useAddNode();

// Enter adds the first match.
function addFirst() {
    const entry = result.value.matches[0];
    if (!entry) return;
    if (entry.kind === 'recipe') addRecipe(entry.data);
    else if (entry.kind === 'miner') addMiner(entry.data, 'Normal');
    else if (entry.kind === 'logistic') addLogistic(entry.data);
    else addStorage();
}
</script>

<template>
    <div class="palette">
        <div class="palette-filter">
            <v-text-field
                v-model="query"
                placeholder="Filter the palette"
                aria-label="Filter recipes, resources and logistics"
                prepend-inner-icon="mdi-magnify"
                density="compact"
                variant="outlined"
                hide-details
                clearable
                autocomplete="off"
                @keydown.enter.prevent="addFirst"
                @keydown.esc.stop="query = ''"
            />
        </div>

        <v-list
            v-if="filtering"
            density="compact"
            aria-label="Matches"
        >
            <v-list-subheader>
                {{ result.total === 1 ? '1 match' : `${result.total} matches` }}
            </v-list-subheader>
            <div
                v-if="!result.total"
                class="px-4 pb-4 text-body-2 text-medium-emphasis"
            >
                Nothing matches “{{ query.trim() }}”.
            </div>
            <PaletteEntry
                v-for="entry in result.matches"
                :key="entry.key"
                :kind="entry.kind"
                :data="entry.data"
                flat
            />
            <div
                v-if="result.total > result.matches.length"
                class="px-4 py-2 text-caption text-medium-emphasis"
            >
                {{ result.total - result.matches.length }} more: type more to narrow.
            </div>
        </v-list>

        <template v-else>
            <MachineList />
            <v-divider />
            <ResourceNodeList />
        </template>
    </div>
</template>

<style scoped>
.palette-filter {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 8px;
  background: rgb(var(--v-theme-surface));
}
</style>
