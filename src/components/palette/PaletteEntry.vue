<script setup>
import { computed } from 'vue';
import ItemIcon from '../common/ItemIcon.vue';
import RecipeSummary from '../RecipeSummary.vue';
import PurityChips from './PurityChips.vue';
import { isAlternateRecipe, shortRecipeName } from './recipeGroups';
import { startPaletteDrag } from './paletteDrag';
import { useAddNode } from '../../composables/useAddNode';

// One addable thing in the palette: a click adds it on a free spot near the
// view centre, a drag onto the canvas adds it where it is dropped.
const props = defineProps({
    // 'recipe' | 'miner' | 'logistic' | 'storage'
    kind: { type: String, required: true },
    // the recipe, spring or machine_node row
    data: { type: Object, required: true },
    // Filter results: show the machine and an "Alt" tag, since the
    // entry is not inside its machine's group.
    flat: { type: Boolean, default: false },
});

const { addRecipe, addMiner, addLogistic, addStorage } = useAddNode();

const alternate = computed(() => props.kind === 'recipe' && isAlternateRecipe(props.data));

const title = computed(() => {
    if (props.kind === 'recipe') return shortRecipeName(props.data);
    if (props.kind === 'miner') return props.data.item.name;
    if (props.kind === 'storage') return 'Storage';
    return props.data.name;
});

const icon = computed(() => {
    if (props.kind === 'recipe' || props.kind === 'miner') return props.data.item.icon;
    return props.data.icon;
});

const caption = computed(() => {
    const parts = [];
    if (props.flat) {
        if (props.kind === 'recipe' || props.kind === 'miner') parts.push(props.data.machine_class.plural);
        else parts.push('Logistics');
    }
    if (props.kind === 'recipe' && shortRecipeName(props.data) !== props.data.item.name) {
        parts.push(`Makes ${props.data.item.name}`);
    }
    if (props.kind === 'storage') parts.push('Item source or sink');
    return parts.join(' · ');
});

const entryRef = computed(() => (props.kind === 'storage'
    ? { kind: 'storage' }
    : { kind: props.kind, id: props.data.id }));

function add() {
    if (props.kind === 'recipe') addRecipe(props.data);
    else if (props.kind === 'miner') addMiner(props.data, 'Normal');
    else if (props.kind === 'logistic') addLogistic(props.data);
    else addStorage();
}
</script>

<template>
    <v-list-item
        class="palette-entry"
        draggable="true"
        @click="add"
        @dragstart="startPaletteDrag($event, entryRef)"
    >
        <template #prepend>
            <ItemIcon
                :src="icon"
                :alt="title"
                :size="24"
            />
        </template>
        <div class="d-flex align-center ga-1">
            <span class="entry-title">{{ title }}</span>
            <v-chip
                v-if="alternate && flat"
                size="x-small"
                label
                variant="outlined"
                class="flex-shrink-0"
            >
                Alt
            </v-chip>
        </div>
        <div
            v-if="caption"
            class="text-caption text-medium-emphasis entry-caption"
        >
            {{ caption }}
        </div>
        <RecipeSummary
            v-if="kind === 'recipe'"
            :recipe="data"
            class="mt-1"
        />
        <PurityChips
            v-else-if="kind === 'miner'"
            :spring="data"
        />
    </v-list-item>
</template>

<style scoped>
.palette-entry {
  min-height: unset;
  padding-block: 6px;
  cursor: grab;
}
.entry-title {
  font-size: 0.875rem;
  line-height: 1.25;
}
.entry-caption {
  line-height: 1.2;
}
</style>
