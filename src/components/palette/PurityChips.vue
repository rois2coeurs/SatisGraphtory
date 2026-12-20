<script setup>
import { startPaletteDrag } from './paletteDrag';
import { useAddNode } from '../../composables/useAddNode';

// Impure / Normal / Pure chips of a resource: a click adds a miner on that
// purity, a drag places it.
const props = defineProps({
    spring: { type: Object, required: true },
});

const { addMiner } = useAddNode();

function onDragStart(event, purity) {
    event.stopPropagation();
    startPaletteDrag(event, { kind: 'miner', id: props.spring.id, purity: purity.name });
}
</script>

<template>
    <div
        class="purity-chips"
        role="group"
        :aria-label="`Add ${spring.item.name} miner`"
    >
        <v-chip
            v-for="purity in spring.purities"
            :key="purity.id"
            size="x-small"
            variant="tonal"
            label
            draggable="true"
            :aria-label="`${purity.name} ${spring.item.name} node`"
            :title="`${purity.name}: ${purity.quantity}/min with a Mk.1 miner`"
            @click.stop="addMiner(spring, purity.name)"
            @keydown.enter.stop
            @dragstart="onDragStart($event, purity)"
        >
            {{ purity.name }}
        </v-chip>
    </div>
</template>

<style scoped>
.purity-chips {
  display: flex;
  gap: 4px;
  margin-top: 4px;
}
</style>
