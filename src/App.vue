<script setup>
import { computed, markRaw, onMounted, onUnmounted, ref, watch } from 'vue';
import { useTheme } from 'vuetify';
import { useDatabaseStore } from './stores/database';
import { createParentAccessor } from './graph/createParentAccessor';
import { clearShareHash, loadSharedGraphFromHash, useExperimentalFeature } from './graph/util';
import { useSchematicsStore } from './stores/schematics';
import { localStore, safeGetMigrated, safeSet } from './safeStorage';
import MachineList from './components/MachineList.vue';
import ResourceNodeList from './components/ResourceNodeList.vue';
import GraphCanvas from './components/GraphCanvas.vue';
import SelectorPanel from './components/SelectorPanel.vue';
import NodeContextMenu from './components/NodeContextMenu.vue';
import SettingsPanel from './components/SettingsPanel.vue';
import InfoList from './components/InfoList.vue';
import HelpFab from './components/HelpFab.vue';
import ShareButton from './components/ShareButton.vue';
import SearchDialog from './components/SearchDialog.vue';
import SchematicMenu from './components/SchematicMenu.vue';

const showOptimize = useExperimentalFeature('opt');

const db = useDatabaseStore();
const schematics = useSchematicsStore();
const error = ref(null);
const graphCanvas = ref(null);
const clearDialogOpen = ref(false);
const searchOpen = ref(false);

const parentAccessor = createParentAccessor(() => db.tables);

onMounted(async () => {
    try {
        db.load();
        // A share link in the URL takes priority over the autosave; it is
        // imported as a new saved schematic and removed from the URL.
        const shared = loadSharedGraphFromHash();
        const data = schematics.resolveStartupGraph(shared);
        if (shared) clearShareHash();
        // markRaw: the graph data is mutated by d3-force on every tick; letting
        // Vue deep-proxy it makes every x/y/vx/vy write go through reactivity.
        parentAccessor.setState({ coreGraphData: data ? markRaw(data) : data });
    } catch (e) {
        error.value = e.message;
        console.error(e);
    }
});

watch(graphCanvas, (canvas) => {
    if (canvas) schematics.attach(canvas.engine);
});

const ready = computed(() => db.isLoaded && parentAccessor.state.coreGraphData !== null);

function handleAddNode(payload) {
    graphCanvas.value?.engine.addNode(payload);
}

function analyze() {
    graphCanvas.value?.engine.analyze();
}

function optimize() {
    graphCanvas.value?.engine.optimize();
}

function confirmClear() {
    graphCanvas.value?.engine.clearGraphData();
    clearDialogOpen.value = false;
}

// Was stored under the un-namespaced 'nightMode' key before.
const NIGHT_MODE_KEY = 'satisgraphtory.nightMode';
const night = ref(safeGetMigrated(localStore, NIGHT_MODE_KEY, 'nightMode') === 'dark' ? 'dark' : 'light');
safeSet(localStore, NIGHT_MODE_KEY, night.value);
const theme = useTheme();
theme.global.name.value = night.value === 'dark' ? 'satisDark' : 'satisLight';

function toggleNight() {
    night.value = night.value === 'dark' ? 'light' : 'dark';
    safeSet(localStore, NIGHT_MODE_KEY, night.value);
    theme.global.name.value = night.value === 'dark' ? 'satisDark' : 'satisLight';
}

const selectedNode = computed(() => graphCanvas.value?.engine.state.selectedNode || null);
const selectedPath = computed(() => graphCanvas.value?.engine.state.selectedPath || null);
const selected = computed(() => selectedNode.value || selectedPath.value);

function handleGlobalKeydown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchOpen.value = true;
    }
}

onMounted(() => window.addEventListener('keydown', handleGlobalKeydown));
onUnmounted(() => {
    window.removeEventListener('keydown', handleGlobalKeydown);
    schematics.detach();
});
</script>

<template>
    <v-app>
        <v-app-bar
            color="primary"
            density="comfortable"
        >
            <v-app-bar-title>Satisgraphtory</v-app-bar-title>
            <template v-if="ready && graphCanvas">
                <SchematicMenu />
                <v-btn
                    variant="text"
                    @click="searchOpen = true"
                >
                    <v-icon start>
                        mdi-magnify
                    </v-icon>
                    Search
                    <span class="search-shortcut">Ctrl+K</span>
                </v-btn>
                <v-btn
                    v-if="showOptimize"
                    variant="text"
                    @click="optimize"
                >
                    <v-icon start>
                        mdi-lightning-bolt
                    </v-icon>
                    Optimize
                </v-btn>
                <v-btn
                    variant="text"
                    @click="analyze"
                >
                    <v-icon start>
                        mdi-cog-outline
                    </v-icon>
                    Analyze
                </v-btn>
                <ShareButton :engine="graphCanvas?.engine" />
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
            width="260"
        >
            <div
                v-if="error"
                class="pa-4 text-error"
            >
                {{ error }}
            </div>
            <template v-else-if="ready && graphCanvas">
                <MachineList @add-node="handleAddNode" />
                <v-divider />
                <ResourceNodeList @add-node="handleAddNode" />
                <v-divider />
                <SettingsPanel :engine="graphCanvas?.engine" />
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
                    :parent-accessor="parentAccessor"
                />
                <SelectorPanel
                    v-if="selected"
                    :selected="selected"
                    :items="db.tables.item"
                    :overclock="selectedNode ? selectedNode.overclock : -1"
                    :engine="graphCanvas?.engine"
                />
                <HelpFab v-if="ready" />
                <NodeContextMenu
                    v-if="ready && graphCanvas"
                    :engine="graphCanvas?.engine"
                />
            </div>
        </v-main>

        <v-dialog
            v-model="clearDialogOpen"
            max-width="400"
        >
            <v-card>
                <v-card-title>Clear Graph?</v-card-title>
                <v-card-text>Are you sure you want to clear everything?</v-card-text>
                <v-card-actions>
                    <v-spacer />
                    <v-btn
                        variant="text"
                        @click="clearDialogOpen = false"
                    >
                        Cancel
                    </v-btn>
                    <v-btn
                        color="secondary"
                        variant="outlined"
                        @click="confirmClear"
                    >
                        <v-icon start>
                            mdi-delete
                        </v-icon>
                        Yes, I'm sure!
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <SearchDialog
            v-if="ready && graphCanvas"
            v-model="searchOpen"
            @add-node="handleAddNode"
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
