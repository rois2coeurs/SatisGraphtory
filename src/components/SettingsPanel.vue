<script setup>
import { computed } from 'vue';
import { useExperimentalFeature } from '../graph/util';
import { useEngine } from '../composables/useEngine';

const nodePhysics = useExperimentalFeature('nodePhysics');

const engine = useEngine();

const snapToGrid = computed({
    get: () => engine.state.snapToGrid,
    set: (value) => engine.setState({ snapToGrid: value }),
});

const showAllBelts = computed({
    get: () => engine.state.showAllBelts !== false,
    set: (value) => engine.setShowAllBelts(value),
});
</script>

<template>
    <div class="pa-4 d-flex flex-column">
        <div class="text-h6 mb-2">
            Settings
        </div>

        <v-checkbox
            v-model="snapToGrid"
            label="Snap To Grid"
            density="compact"
            hide-details
        />
        <v-checkbox
            v-model="showAllBelts"
            label="Show All Belts"
            density="compact"
            hide-details
            class="mb-2"
        />

        <v-btn
            v-if="nodePhysics"
            variant="tonal"
            block
            class="mb-2"
            @click="engine.jiggle()"
        >
            <v-icon start>
                mdi-shuffle
            </v-icon>
            Rejiggle Graph
        </v-btn>

        <v-btn
            variant="tonal"
            block
            @click="engine.resetCamera()"
        >
            <v-icon start>
                mdi-restore
            </v-icon>
            Reset Camera
        </v-btn>

        <template v-if="nodePhysics">
            <v-btn
                variant="tonal"
                block
                class="mt-2"
                @click="engine.fixNodes()"
            >
                <v-icon start>
                    mdi-pin
                </v-icon>
                Fix Nodes
            </v-btn>
            <v-btn
                variant="tonal"
                block
                class="mt-2"
                @click="engine.unfixNodes()"
            >
                <v-icon start>
                    mdi-pin-off
                </v-icon>
                Unfix Nodes
            </v-btn>
        </template>
    </div>
</template>
