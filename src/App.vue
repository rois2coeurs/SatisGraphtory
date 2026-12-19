<script setup>
import { computed, markRaw, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useDisplay } from 'vuetify';
import { useDatabaseStore } from './stores/database';
import { clearShareHash, loadSharedGraphFromHash } from './graph/util';
import { useSchematicsStore } from './stores/schematics';
import MachineList from './components/MachineList.vue';
import ResourceNodeList from './components/ResourceNodeList.vue';
import GraphCanvas from './components/GraphCanvas.vue';
import SelectorPanel from './components/SelectorPanel.vue';
import NodeContextMenu from './components/NodeContextMenu.vue';
import MissingItemMenu from './components/MissingItemMenu.vue';
import HelpCenter from './components/help/HelpCenter.vue';
import EmptyCanvasHint from './components/help/EmptyCanvasHint.vue';
import ZoomControls from './components/ZoomControls.vue';
import SearchDialog from './components/SearchDialog.vue';
import AppBarActions from './components/shell/AppBarActions.vue';
import { useNightMode } from './composables/useNightMode';
import { usePalette } from './composables/usePalette';
import { provideEngine } from './composables/useEngine';

const db = useDatabaseStore();
const schematics = useSchematicsStore();
const error = ref(null);
const graphCanvas = ref(null);
const searchOpen = ref(false);
// Text the search dialog opens with (e.g. an item from the missing-item menu).
const searchQuery = ref('');

function openSearch(query = '') {
    searchQuery.value = query;
    searchOpen.value = true;
}

// Width of the left palette drawer (px); also exposed to CSS as
// --drawer-width (0 when the drawer overlays the canvas).
const DRAWER_WIDTH = 260;

// From md (960px) up the palette is a permanent drawer; below it a temporary
// overlay opened with ≡ that closes after a node is added (useAddNode).
const { mdAndUp, lgAndUp } = useDisplay();
const { paletteOpen, paletteTemporary, togglePalette } = usePalette();
watch(mdAndUp, (wide) => {
    paletteTemporary.value = !wide;
    paletteOpen.value = wide;
}, { immediate: true });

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

// flush 'post': run after GraphCanvas's onMounted has mounted the engine,
// even when something else (a directive in the app bar) flushes earlier.
watch(engine, (value) => {
    if (!value) return;
    schematics.attach(value);
    value.on('notify', ({ text, color, key }) => schematics.notify(text, color, null, key));
}, { flush: 'post' });

const ready = computed(() => db.isLoaded && initialGraph.value !== null);

const { night } = useNightMode();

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
    <v-app :style="{ '--drawer-width': mdAndUp ? `${DRAWER_WIDTH}px` : '0px' }">
        <v-app-bar
            color="primary"
            density="comfortable"
        >
            <template #prepend>
                <v-app-bar-nav-icon
                    v-if="!mdAndUp"
                    v-tooltip:bottom="'Palette'"
                    aria-label="Palette"
                    @click="togglePalette"
                />
            </template>
            <span
                v-if="lgAndUp"
                class="app-title text-h6 ml-1 mr-2"
            >SatisGraphtory</span>
            <AppBarActions
                v-if="ready && engine"
                @search="openSearch()"
            />
        </v-app-bar>

        <v-navigation-drawer
            v-model="paletteOpen"
            :permanent="mdAndUp"
            :temporary="!mdAndUp"
            :width="DRAWER_WIDTH"
            aria-label="Node palette"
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
            </template>
            <div
                v-else
                class="pa-4"
            >
                Loading data&hellip;
            </div>
        </v-navigation-drawer>

        <!-- U06: the inspector goes here, as a right-hand drawer
             (v-navigation-drawer location="right", 320px; a bottom sheet below md). -->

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

.app-title {
  white-space: nowrap;
  font-weight: 500;
}
</style>
