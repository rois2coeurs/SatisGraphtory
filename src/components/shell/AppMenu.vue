<script setup>
import { computed, ref } from 'vue';
import { useEngine } from '../../composables/useEngine';
import { useHelp } from '../../composables/useHelp';
import { useNightMode } from '../../composables/useNightMode';
import { useExperimentalFeature } from '../../graph/util';

// The app bar's ⋮ overflow menu: view settings, help and Clear graph. With
// `compact` (below md) it also holds the actions the narrow app bar drops.
defineProps({ compact: { type: Boolean, default: false } });
const emit = defineEmits(['optimize', 'share', 'clear']);

const engine = useEngine();
const { openHelp, openShortcuts } = useHelp();
const { night, toggleNight } = useNightMode();
const nodePhysics = useExperimentalFeature('nodePhysics');

const open = ref(false);

const snapToGrid = computed(() => engine.state.snapToGrid);
const showAllBelts = computed(() => engine.state.showAllBelts !== false);

// Toggles keep the menu open; actions close it.
function run(action) {
    open.value = false;
    action();
}
</script>

<template>
    <v-menu
        v-model="open"
        location="bottom end"
        :close-on-content-click="false"
    >
        <template #activator="{ props: menuProps }">
            <v-tooltip
                text="More"
                location="bottom"
            >
                <template #activator="{ props: tooltipProps }">
                    <v-btn
                        v-bind="{ ...menuProps, ...tooltipProps }"
                        icon="mdi-dots-vertical"
                        aria-label="More"
                    />
                </template>
            </v-tooltip>
        </template>

        <v-list
            density="compact"
            min-width="260"
            class="app-menu"
        >
            <template v-if="compact">
                <v-list-item
                    title="Redo"
                    prepend-icon="mdi-redo"
                    :disabled="!engine.state.canRedo"
                    @click="run(engine.redo)"
                >
                    <template #append>
                        <span class="key">Ctrl+Y</span>
                    </template>
                </v-list-item>
                <v-list-item
                    title="Optimize"
                    subtitle="Overclock to match inputs"
                    prepend-icon="mdi-lightning-bolt"
                    @click="run(() => emit('optimize'))"
                />
                <v-list-item
                    title="Share"
                    prepend-icon="mdi-share-variant"
                    @click="run(() => emit('share'))"
                />
                <v-divider class="my-1" />
            </template>

            <v-list-item
                :title="night === 'dark' ? 'Day mode' : 'Night mode'"
                :prepend-icon="night === 'dark' ? 'mdi-weather-sunny' : 'mdi-weather-night'"
                @click="toggleNight"
            />
            <v-list-item
                title="Snap to grid"
                :prepend-icon="snapToGrid ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'"
                role="menuitemcheckbox"
                :aria-checked="String(snapToGrid)"
                @click="engine.setState({ snapToGrid: !snapToGrid })"
            />
            <v-list-item
                title="Show all belts"
                :prepend-icon="showAllBelts ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'"
                role="menuitemcheckbox"
                :aria-checked="String(showAllBelts)"
                @click="engine.setShowAllBelts(!showAllBelts)"
            />
            <template v-if="nodePhysics">
                <v-list-item
                    title="Rejiggle graph"
                    prepend-icon="mdi-shuffle"
                    @click="run(engine.jiggle)"
                />
                <v-list-item
                    title="Fix nodes"
                    prepend-icon="mdi-pin"
                    @click="run(engine.fixNodes)"
                />
                <v-list-item
                    title="Unfix nodes"
                    prepend-icon="mdi-pin-off"
                    @click="run(engine.unfixNodes)"
                />
            </template>

            <v-divider class="my-1" />
            <v-list-item
                title="Help"
                prepend-icon="mdi-help-circle-outline"
                @click="run(() => openHelp())"
            />
            <v-list-item
                title="Keyboard shortcuts"
                prepend-icon="mdi-keyboard-outline"
                @click="run(openShortcuts)"
            >
                <template #append>
                    <span class="key">?</span>
                </template>
            </v-list-item>

            <v-divider class="my-1" />
            <v-list-item
                title="Clear graph…"
                prepend-icon="mdi-delete-outline"
                base-color="error"
                @click="run(() => emit('clear'))"
            />
        </v-list>
    </v-menu>
</template>

<style scoped>
/* base .key style lives in app.css */
.key {
    padding: 0 5px;
    font-size: 0.75rem;
}
</style>
