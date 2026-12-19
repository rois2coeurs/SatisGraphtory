<script setup>
import { computed } from 'vue';
import { adjacentTier } from '../../graph/nodeActions';
import { useEngine } from '../../composables/useEngine';

// Header of the selector panel: the tier (instance) name of the selected
// node or path, with down/up buttons when it has other tiers.
const props = defineProps({
    // selected node or link
    target: { type: Object, required: true },
    // show the downgrade / upgrade buttons
    switchable: { type: Boolean, default: false },
});

const engine = useEngine();

const instanceName = computed(() => {
    engine.state.revision;
    return props.target.instance ? props.target.instance.name : '';
});

// step: +1 upgrade, -1 downgrade
function changeTier(step) {
    const instance = adjacentTier(props.target, step);
    if (instance) engine.setNodeTier(props.target, instance);
}
</script>

<template>
    <div class="selector-header">
        <div
            v-if="switchable"
            class="d-flex align-center"
        >
            <v-btn
                v-tooltip:bottom="'Lower tier'"
                icon
                size="small"
                color="secondary"
                variant="text"
                aria-label="Lower tier"
                @click="changeTier(-1)"
            >
                <v-icon>mdi-chevron-down</v-icon>
            </v-btn>
            <span class="font-weight-medium">{{ instanceName }}</span>
            <v-btn
                v-tooltip:bottom="'Higher tier'"
                icon
                size="small"
                color="primary"
                variant="text"
                aria-label="Higher tier"
                @click="changeTier(1)"
            >
                <v-icon>mdi-chevron-up</v-icon>
            </v-btn>
        </div>
        <div
            v-else
            class="font-weight-medium"
        >
            {{ instanceName }}
        </div>
    </div>
</template>

<style scoped>
.selector-header {
  padding: 10px 16px;
  background: rgba(var(--v-theme-secondary), 0.12);
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
