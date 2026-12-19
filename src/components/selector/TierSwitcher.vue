<script setup>
import { computed } from 'vue';
import { adjacentTier } from '../../graph/nodeActions';
import { useEngine } from '../../composables/useEngine';

// Tier row of the inspector: the tier ("Mk.2") of the selected node or
// path, with lower / higher buttons when it has other tiers.
const props = defineProps({
    // selected node or link
    target: { type: Object, required: true },
    // show the downgrade / upgrade buttons
    switchable: { type: Boolean, default: false },
});

const engine = useEngine();

// "Mk.2", else the instance's full name
const tierName = (instance) => instance.machine_version?.name || instance.name;

const tier = computed(() => {
    engine.state.revision;
    const instance = props.target.instance;
    if (!instance) return '';
    return tierName(instance);
});

const lower = computed(() => {
    engine.state.revision;
    return adjacentTier(props.target, -1);
});
const higher = computed(() => {
    engine.state.revision;
    return adjacentTier(props.target, 1);
});

const lowerTip = computed(() => (lower.value ? `Lower tier (${tierName(lower.value)})` : 'Already the lowest tier'));
const higherTip = computed(() => (higher.value ? `Higher tier (${tierName(higher.value)})` : 'Already the highest tier'));

function setTier(instance) {
    if (instance) engine.setNodeTier(props.target, instance);
}
</script>

<template>
    <div class="tier-row">
        <span class="text-body-2 text-medium-emphasis tier-caption">Tier</span>
        <template v-if="switchable">
            <span v-tooltip:bottom="lowerTip">
                <v-btn
                    icon="mdi-chevron-down"
                    size="small"
                    variant="text"
                    aria-label="Lower tier"
                    :disabled="!lower"
                    @click="setTier(lower)"
                />
            </span>
            <span class="tier-value font-weight-medium">{{ tier }}</span>
            <span v-tooltip:bottom="higherTip">
                <v-btn
                    icon="mdi-chevron-up"
                    size="small"
                    variant="text"
                    color="primary"
                    aria-label="Higher tier"
                    :disabled="!higher"
                    @click="setTier(higher)"
                />
            </span>
        </template>
        <span
            v-else
            class="tier-value font-weight-medium"
        >{{ tier }}</span>
    </div>
</template>

<style scoped>
.tier-row {
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 40px;
}
.tier-caption {
    flex: 1 1 auto;
}
.tier-value {
    min-width: 44px;
    text-align: center;
    font-variant-numeric: tabular-nums;
}
</style>
