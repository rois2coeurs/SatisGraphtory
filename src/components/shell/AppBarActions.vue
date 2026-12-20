<script setup>
import { ref } from 'vue';
import { useDisplay } from 'vuetify';
import { useEngine } from '../../composables/useEngine';
import { useSchematicsStore } from '../../stores/schematics';
import SchematicMenu from '../SchematicMenu.vue';
import ShareDialog from '../ShareDialog.vue';
import ConfirmDialog from '../common/ConfirmDialog.vue';
import AppMenu from './AppMenu.vue';
import { useInspector } from '../../composables/useInspector';

// App bar contents once the graph engine exists: schematic menu, undo/redo,
// search, Optimize, Share, the inspector toggle and the ⋮ menu. Below md only the schematic, undo,
// a search icon, the inspector toggle and ⋮ stay; the rest moves into ⋮.
const emit = defineEmits(['search']);

const engine = useEngine();
const schematics = useSchematicsStore();
const { mdAndUp } = useDisplay();
const { inspectorOpen, inspectorAsSheet, toggleInspector } = useInspector();

const shareOpen = ref(false);
const clearDialogOpen = ref(false);

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl+';

// Optimize, then report what changed with an Undo (the run is one undo
// history entry).
function optimize() {
    // earlier edits get their own history entry
    engine.flushChanges();
    const changed = engine.optimize();
    if (!changed) {
        schematics.notify('Overclocks already match the inputs: nothing changed.');
        return;
    }
    engine.flushChanges();
    const optimizedKey = engine.snapshot().key;
    const machines = changed === 1 ? 'machine' : 'machines';
    schematics.notify(`Overclock adjusted on ${changed} ${machines}.`, 'info', {
        text: 'Undo',
        onClick: () => {
            engine.flushChanges();
            // only undo the optimization itself, not a later edit
            if (engine.snapshot().key !== optimizedKey) {
                schematics.notify('The graph changed since: use Undo (Ctrl+Z) step by step.', 'warning');
                return;
            }
            engine.undo();
        },
    });
}

function confirmClear() {
    engine.clearGraphData();
    clearDialogOpen.value = false;
}
</script>

<template>
    <SchematicMenu />

    <v-tooltip location="bottom">
        <template #activator="{ props: tooltip }">
            <!-- span: a disabled button gets no hover, so the tooltip hangs on the wrapper -->
            <span v-bind="tooltip">
                <v-btn
                    icon="mdi-undo"
                    aria-label="Undo"
                    :disabled="!engine.state.canUndo"
                    @click="engine.undo()"
                />
            </span>
        </template>
        Undo <span class="key">{{ mod }}Z</span>
    </v-tooltip>
    <v-tooltip
        v-if="mdAndUp"
        location="bottom"
    >
        <template #activator="{ props: tooltip }">
            <span v-bind="tooltip">
                <v-btn
                    icon="mdi-redo"
                    aria-label="Redo"
                    :disabled="!engine.state.canRedo"
                    @click="engine.redo()"
                />
            </span>
        </template>
        Redo <span class="key">{{ mod }}Y</span>
    </v-tooltip>

    <button
        v-if="mdAndUp"
        type="button"
        class="search-field ml-3"
        aria-label="Search machines and items"
        @click="emit('search')"
    >
        <v-icon size="20">
            mdi-magnify
        </v-icon>
        <span class="search-placeholder">Search…</span>
        <span class="key search-key">{{ mod }}K</span>
    </button>
    <v-tooltip
        v-else
        text="Search"
        location="bottom"
    >
        <template #activator="{ props: tooltip }">
            <v-btn
                v-bind="tooltip"
                icon="mdi-magnify"
                aria-label="Search machines and items"
                @click="emit('search')"
            />
        </template>
    </v-tooltip>

    <v-spacer />

    <template v-if="mdAndUp">
        <v-tooltip
            location="bottom"
            max-width="300"
        >
            <template #activator="{ props: tooltip }">
                <v-btn
                    v-bind="tooltip"
                    variant="text"
                    prepend-icon="mdi-lightning-bolt"
                    @click="optimize"
                >
                    Optimize
                </v-btn>
            </template>
            Set each machine's overclock to what its inputs can feed (up to 250%),
            so no machine waits on input. Undoable.
        </v-tooltip>
        <v-btn
            variant="text"
            prepend-icon="mdi-share-variant"
            @click="shareOpen = true"
        >
            Share
        </v-btn>
    </template>

    <v-tooltip location="bottom">
        <template #activator="{ props: tooltip }">
            <v-btn
                v-bind="tooltip"
                :icon="inspectorAsSheet ? 'mdi-dock-bottom' : 'mdi-dock-right'"
                :active="inspectorOpen"
                :aria-pressed="inspectorOpen ? 'true' : 'false'"
                aria-label="Inspector"
                @click="toggleInspector"
            />
        </template>
        {{ inspectorOpen ? 'Hide inspector' : 'Show inspector' }}
    </v-tooltip>

    <AppMenu
        :compact="!mdAndUp"
        @optimize="optimize"
        @share="shareOpen = true"
        @clear="clearDialogOpen = true"
    />

    <ShareDialog v-model="shareOpen" />
    <ConfirmDialog
        v-model="clearDialogOpen"
        title="Clear Graph?"
        text="Are you sure you want to clear everything?"
        confirm-text="Yes, I'm sure!"
        @confirm="confirmClear"
    />
</template>

<style scoped>
/* Looks like a text field, acts as a button that opens the search dialog. */
.search-field {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 280px;
    height: 36px;
    padding: 0 8px 0 10px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.55);
    color: inherit;
    font: inherit;
    font-size: 0.875rem;
    cursor: pointer;
    transition: background-color 0.15s;
}
.search-field:hover {
    background: rgba(255, 255, 255, 0.75);
}
.search-field:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 1px;
}
.search-placeholder {
    flex: 1 1 auto;
    text-align: left;
    opacity: 0.75;
}
/* base .key style lives in app.css */
.key {
    margin-left: 6px;
    padding: 0 5px;
    font-size: 0.8em;
}
.search-key {
    margin-left: 0;
    /* the bar is orange in both themes: keep the badge dark-on-light */
    background: rgba(0, 0, 0, 0.08);
    border-color: rgba(0, 0, 0, 0.3);
}
</style>
