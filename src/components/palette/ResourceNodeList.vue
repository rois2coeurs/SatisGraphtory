<script setup>
import { computed } from 'vue';
import { useDatabaseStore } from '../../stores/database';
import PaletteEntry from './PaletteEntry.vue';
import { usePalette } from '../../composables/usePalette';

// Miners and logistics of the palette, as expandable groups.
const db = useDatabaseStore();
const { openGroups } = usePalette();

const minerSprings = computed(() => {
    if (!db.tables) return [];
    return db.tables.spring.filter(spring => spring.spring_type.name === 'Miner');
});

const logisticNodes = computed(() => db.logisticMachineNodes);
const storageNode = computed(() => db.storageMachineNode);
</script>

<template>
    <v-list
        v-model:opened="openGroups"
        density="compact"
        class="resource-list"
    >
        <v-list-group value="miners">
            <template #activator="{ props }">
                <v-list-item
                    v-bind="props"
                    title="Miners"
                    prepend-icon="mdi-pickaxe"
                />
            </template>
            <PaletteEntry
                v-for="spring in minerSprings"
                :key="spring.id"
                kind="miner"
                :data="spring"
            />
        </v-list-group>

        <v-list-group value="logistics">
            <template #activator="{ props }">
                <v-list-item
                    v-bind="props"
                    title="Logistics"
                    prepend-icon="mdi-source-branch"
                />
            </template>
            <PaletteEntry
                v-for="node in logisticNodes"
                :key="node.id"
                kind="logistic"
                :data="node"
            />
            <PaletteEntry
                v-if="storageNode"
                kind="storage"
                :data="storageNode"
            />
        </v-list-group>
    </v-list>
</template>

<style scoped>
/* Same title indent as the machine groups (24px image + 16px gap). */
.resource-list {
  --v-list-prepend-gap: 16px;
}
.resource-list :deep(.v-list-group__items) {
  --indent-padding: 0px;
  background: rgba(var(--v-theme-on-surface), 0.03);
}
</style>
