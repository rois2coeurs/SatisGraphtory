<script setup>
import { computed, markRaw, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useDatabaseStore } from './stores/database';
import { clearShareHash, loadSharedGraphFromHash } from './graph/util';
import { useSchematicsStore } from './stores/schematics';
import MachineList from './components/MachineList.vue';
import ResourceNodeList from './components/ResourceNodeList.vue';
import GraphCanvas from './components/GraphCanvas.vue';
import SelectorPanel from './components/SelectorPanel.vue';
import NodeContextMenu from './components/NodeContextMenu.vue';
import MissingItemMenu from './components/MissingItemMenu.vue';
import SettingsPanel from './components/SettingsPanel.vue';
import InfoList from './components/InfoList.vue';
import HelpCenter from './components/help/HelpCenter.vue';
import EmptyCanvasHint from './components/help/EmptyCanvasHint.vue';
import ZoomControls from './components/ZoomControls.vue';
import ShareButton from './components/ShareButton.vue';
import SearchDialog from './components/SearchDialog.vue';
import SchematicMenu from './components/SchematicMenu.vue';
import ConfirmDialog from './components/common/ConfirmDialog.vue';
import { useNightMode } from './composables/useNightMode';
import { provideEngine } from './composables/useEngine';

const db = useDatabaseStore();
const schematics = useSchematicsStore();
const error = ref(null);
const graphCanvas = ref(null);
const clearDialogOpen = ref(false);
const searchOpen = ref(false);
// Text the search dialog opens with (e.g. an item from the missing-item menu).
const searchQuery = ref('');

function openSearch(query = '') {
    searchQuery.value = query;
    searchOpen.value = true;
}

// Width of the left drawer (px); also exposed to CSS as --drawer-width.
const DRAWER_WIDTH = 260;

// Graph document the canvas starts with (null until resolved at startup).
const initialGraph = shallowRef(null);
const tables = () => db.tables;

onMounted(async () => {
    try {
        db.load();
        // A share link in the URL takes priority over the autosave; it is
        // imported as a new saved schematic (a broken one is reported); either
        // way it is removed from the URL.
        const shared = loadSharedGraphFromHash();
        const data = schematics.resolveStartupGraph(shared);
        if (shared) clearShareHash();
        // markRaw: the graph data is mutated by d3-force on every tick; letting
        // Vue deep-proxy it makes every x/y/vx/vy write go through reactivity.
        initialGraph.value = data ? markRaw(data) : data;
    } catch (e) {
        error.value = e.message;
        console.error(e);
    }
});

// The graph engine, once GraphCanvas has mounted (provided to every
// component through useEngine()).
const engine = computed(() => graphCanvas.value?.engine || null);
provideEngine(engine);

watch(engine, (value) => {
    if (!value) return;
    schematics.attach(value);
    value.on('notify', ({ text, color, key }) => schematics.notify(text, color, null, key));
});

const ready = computed(() => db.isLoaded && initialGraph.value !== null);

// Optimize, then report what changed with an Undo (the run is one undo
// history entry).
function optimize() {
    const e = engine.value;
    if (!e) return;
    // earlier edits get their own history entry
    e.flushChanges();
    const changed = e.optimize();
    if (!changed) {
        schematics.notify('Overclocks already match the inputs: nothing changed.');
        return;
    }
    e.flushChanges();
    const optimizedKey = e.snapshot().key;
    const machines = changed === 1 ? 'machine' : 'machines';
    schematics.notify(`Overclock adjusted on ${changed} ${machines}.`, 'info', {
        text: 'Undo',
        onClick: () => {
            e.flushChanges();
            // only undo the optimization itself, not a later edit
            if (e.snapshot().key !== optimizedKey) {
                schematics.notify('The graph changed since: use Undo (Ctrl+Z) step by step.', 'warning');
                return;
            }
            e.undo();
        },
    });
}

function confirmClear() {
    engine.value?.clearGraphData();
    clearDialogOpen.value = false;
}

const { night, toggleNight } = useNightMode();

function handleGlobalKeydown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openSearch();
    }
}

onMounted(() => window.addEventListener('keydown', handleGlobalKeydown));
onUnmounted(() => {
    window.removeEventListener('keydown', handleGlobalKeydown);
    schematics.detach();
});
</script>

<template>
    <v-app :style="{ '--drawer-width': `${DRAWER_WIDTH}px` }">
        <v-app-bar
            color="primary"
            density="comfortable"
        >
            <v-app-bar-title>Satisgraphtory</v-app-bar-title>
            <template v-if="ready && engine">
                <SchematicMenu />
                <v-btn
                    variant="text"
                    @click="openSearch()"
                >
                    <v-icon start>
                        mdi-magnify
                    </v-icon>
                    Search
                    <span class="search-shortcut">Ctrl+K</span>
                </v-btn>
                <v-tooltip
                    location="bottom"
                    max-width="300"
                >
                    <template #activator="{ props: tooltip }">
                        <v-btn
                            v-bind="tooltip"
                            variant="text"
                            @click="optimize"
                        >
                            <v-icon start>
                                mdi-lightning-bolt
                            </v-icon>
                            Optimize
                        </v-btn>
                    </template>
                    Set each machine's overclock to what its inputs can feed (up to 250%),
                    so no machine waits on input. Undoable.
                </v-tooltip>
                <ShareButton />
                <v-btn
                    variant="text"
                    @click="clearDialogOpen = true"
                >
                    <v-icon start>
                        mdi-delete
                    </v-icon>
                    Clear
                </v-btn>
                <v-btn
                    variant="text"
                    @click="toggleNight"
                >
                    <v-icon start>
                        {{ night === 'dark' ? 'mdi-weather-sunny' : 'mdi-weather-night' }}
                    </v-icon>
                    {{ night === 'dark' ? 'Day' : 'Night' }}
                </v-btn>
            </template>
        </v-app-bar>

        <v-navigation-drawer
            permanent
            :width="DRAWER_WIDTH"
        >
            <div
                v-if="error"
                class="pa-4 text-error"
            >
                {{ error }}
            </div>
            <template v-else-if="ready && engine">
                <MachineList />
                <v-divider />
                <ResourceNodeList />
                <v-divider />
                <SettingsPanel />
                <v-divider />
                <InfoList />
            </template>
            <div
                v-else
                class="pa-4"
            >
                Loading data&hellip;
            </div>
        </v-navigation-drawer>

        <v-main class="app-main">
            <div
                id="svgParent"
                class="graph-container"
                :class="{ dark: night === 'dark' }"
            >
                <GraphCanvas
                    v-if="ready"
                    ref="graphCanvas"
                    :tables="tables"
                    :initial-graph="initialGraph"
                />
                <EmptyCanvasHint
                    v-if="ready && engine"
                    @search="searchOpen = true"
                />
                <SelectorPanel v-if="ready && engine" />
                <ZoomControls v-if="ready && engine" />
                <HelpCenter v-if="ready" />
                <NodeContextMenu v-if="ready && engine" />
                <MissingItemMenu
                    v-if="ready && engine"
                    @search="openSearch"
                />
            </div>
        </v-main>

        <ConfirmDialog
            v-model="clearDialogOpen"
            title="Clear Graph?"
            text="Are you sure you want to clear everything?"
            confirm-text="Yes, I'm sure!"
            @confirm="confirmClear"
        />

        <SearchDialog
            v-if="ready && engine"
            v-model="searchOpen"
            :initial-query="searchQuery"
        />
    </v-app>
</template>

<style scoped>
.app-main {
  display: flex;
}
.app-main :deep(.v-main__wrap) {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
}
.graph-container {
  flex: 1 1 auto;
  display: flex;
  min-width: 0;
  min-height: 0;
  position: relative;
}

.search-shortcut {
  margin-left: 8px;
  padding: 0 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.2);
  font-family: 'Roboto Mono', ui-monospace, monospace;
  font-size: 0.75em;
}
</style>
