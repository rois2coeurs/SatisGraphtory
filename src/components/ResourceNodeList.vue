<script setup>
import { computed } from 'vue';
import { useDatabaseStore } from '../stores/database';
import { buildMinerNodePayload, buildLogisticNodePayload, buildStorageNodePayload } from '../graph/nodePayloads';

const emit = defineEmits(['add-node']);

const db = useDatabaseStore();

const minerSprings = computed(() => {
    if (!db.tables) return [];
    return db.tables.spring.filter(spring => spring.spring_type.name === 'Miner');
});

const logisticNodes = computed(() => db.logisticMachineNodes);
const storageNode = computed(() => db.storageMachineNode);

function addMiner(spring, purityName) {
    emit('add-node', buildMinerNodePayload(spring, purityName, db.tables));
}

function addLogistic(node) {
    emit('add-node', buildLogisticNodePayload(node, db.tables));
}

function addStorage() {
    emit('add-node', buildStorageNodePayload(db.tables));
}
</script>

<template>
    <v-list density="compact">
        <v-list-item title="Miners">
            <template #prepend>
                <v-icon>mdi-pickaxe</v-icon>
            </template>

            <v-menu
                activator="parent"
                location="end"
                :close-on-content-click="false"
            >
                <v-list density="compact">
                    <v-list-item
                        v-for="spring in minerSprings"
                        :key="spring.id"
                        :title="spring.item.name"
                    >
                        <template #prepend>
                            <v-avatar
                                size="20"
                                rounded="0"
                            >
                                <v-img
                                    :src="spring.item.icon"
                                    :alt="spring.item.name"
                                />
                            </v-avatar>
                        </template>

                        <v-menu
                            activator="parent"
                            location="end"
                            :close-on-content-click="true"
                            submenu
                        >
                            <v-list density="compact">
                                <v-list-item
                                    v-for="purity in spring.purities"
                                    :key="purity.id"
                                    :title="purity.name"
                                    @click="addMiner(spring, purity.name)"
                                />
                            </v-list>
                        </v-menu>
                    </v-list-item>
                </v-list>
            </v-menu>
        </v-list-item>

        <v-list-item title="Logistics">
            <template #prepend>
                <v-icon>mdi-source-branch</v-icon>
            </template>

            <v-menu
                activator="parent"
                location="end"
                :close-on-content-click="true"
            >
                <v-list density="compact">
                    <v-list-item
                        v-for="node in logisticNodes"
                        :key="node.id"
                        :title="node.name"
                        @click="addLogistic(node)"
                    >
                        <template #prepend>
                            <v-avatar
                                size="20"
                                rounded="0"
                            >
                                <v-img
                                    :src="node.icon"
                                    :alt="node.name"
                                />
                            </v-avatar>
                        </template>
                    </v-list-item>
                    <v-list-item
                        v-if="storageNode"
                        title="Storage"
                        subtitle="Item source or sink"
                        @click="addStorage"
                    >
                        <template #prepend>
                            <v-avatar
                                size="20"
                                rounded="0"
                            >
                                <v-img
                                    :src="storageNode.icon"
                                    alt="Storage"
                                />
                            </v-avatar>
                        </template>
                    </v-list-item>
                </v-list>
            </v-menu>
        </v-list-item>
    </v-list>
</template>
