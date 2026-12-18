<script setup>
import { computed } from 'vue';
import { useDatabaseStore } from '../stores/database';
import { buildMinerNodePayload, buildLogisticNodePayload, buildStorageNodePayload } from '../graph/nodePayloads';
import ItemIcon from './common/ItemIcon.vue';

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
                            <ItemIcon
                                :src="spring.item.icon"
                                :alt="spring.item.name"
                            />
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
                            <ItemIcon
                                :src="node.icon"
                                :alt="node.name"
                            />
                        </template>
                    </v-list-item>
                    <v-list-item
                        v-if="storageNode"
                        title="Storage"
                        subtitle="Item source or sink"
                        @click="addStorage"
                    >
                        <template #prepend>
                            <ItemIcon
                                :src="storageNode.icon"
                                alt="Storage"
                            />
                        </template>
                    </v-list-item>
                </v-list>
            </v-menu>
        </v-list-item>
    </v-list>
</template>
