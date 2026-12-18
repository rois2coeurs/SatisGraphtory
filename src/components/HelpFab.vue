<script setup>
import { ref } from "vue";
import { localStore, safeGet, safeSet } from "../safeStorage";

const dontShowAgain = safeGet(localStore, "dontShowAgainv2") === "1";
safeSet(localStore, "dontShowAgainv2", dontShowAgain ? "1" : "0");

const open = ref(!dontShowAgain);
const dontShow = ref(dontShowAgain);

function toggleDontShow(value) {
    dontShow.value = value;
    safeSet(localStore, "dontShowAgainv2", value ? "1" : "0");
}

const legend = [
    {
        color: "gold",
        text: "a node/belt isn't receiving enough input to run at its target rate",
    },
    {
        color: "LightCoral",
        text: "a node/belt is being asked to carry more than it can handle",
    },
    {
        color: "LightBlue",
        text: "a belt's throughput number is an approximation (only happens in factories with a loop)",
    },
];
</script>

<template>
    <v-btn
        id="helpFab"
        icon
        color="secondary"
        class="help-fab"
        @click="open = true"
    >
        <v-icon>mdi-help</v-icon>
    </v-btn>

    <v-dialog
        v-model="open"
        max-width="560"
    >
        <v-card>
            <v-toolbar
                color="secondary"
                density="comfortable"
            >
                <v-icon class="ml-4 mr-2">
                    mdi-help-circle-outline
                </v-icon>
                <v-toolbar-title>Welcome to SatisGraphtory!</v-toolbar-title>
                <v-btn
                    icon
                    variant="text"
                    @click="open = false"
                >
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-toolbar>

            <v-card-text>
                <p class="text-body-1">
                    This is a factory planner/optimizer/analyzer tool for
                    factories old and new, meant to accompany the game
                    Satisfactory by Coffee Stain Studios.
                </p>

                <v-alert
                    type="success"
                    variant="tonal"
                    density="compact"
                    class="mt-3"
                >
                    This tool will always be free.
                </v-alert>

                <div class="text-overline mt-5 mb-1">
                    Graph Basics
                </div>
                <ul class="basics-list">
                    <li>
                        Use the <span class="key">left menu</span> to add
                        machines to the diagram
                    </li>
                    <li>
                        <span class="key">CLICK</span> on a node/path to select
                        it
                    </li>
                    <li>
                        <span class="key">BACKSPACE</span> on selected
                        nodes/path to delete them
                    </li>
                    <li>
                        Hold <span class="key">SHIFT</span> and drag from node
                        to node to create belts
                    </li>
                    <li>
                        <span class="key">MOUSE SCROLL</span> on a node to
                        control its overclock
                    </li>
                    <li>
                        <span class="key">CTRL</span>/<span class="key">SHIFT</span>
                        + <span class="key">CLICK</span> to add/remove a node from
                        the selection
                    </li>
                    <li>
                        Hold <span class="key">SHIFT</span> and drag on empty space
                        to box-select nodes (add <span class="key">CTRL</span> to
                        extend the selection); drag a selected node to move them all
                    </li>
                    <li>
                        <span class="key">CTRL+C</span> / <span class="key">CTRL+V</span>
                        to copy/paste nodes, <span class="key">CTRL+X</span> to cut,
                        <span class="key">CTRL+A</span> to select all
                    </li>
                    <li>
                        <span class="key">CTRL+Z</span> to undo,
                        <span class="key">CTRL+Y</span> /
                        <span class="key">CTRL+SHIFT+Z</span> to redo
                    </li>
                    <li>
                        <span class="key">MOUSE SCROLL</span> on empty space or
                        <span class="key">CTRL+SCROLL</span> anywhere to zoom
                    </li>
                </ul>

                <div class="text-overline mt-4 mb-1">
                    Sharing
                </div>
                <v-list
                    density="compact"
                    class="pa-0 wrap-list"
                >
                    <v-list-item>
                        <template #prepend>
                            <v-icon color="secondary">
                                mdi-share-variant
                            </v-icon>
                        </template>
                        Generate a share code with the Share button in the top
                        right.
                    </v-list-item>
                </v-list>

                <div class="text-overline mt-4 mb-1">
                    Legend
                </div>
                <v-list
                    density="compact"
                    class="pa-0 wrap-list"
                >
                    <v-list-item
                        v-for="entry in legend"
                        :key="entry.text"
                    >
                        <template #prepend>
                            <v-icon :style="{ color: entry.color }">
                                mdi-circle
                            </v-icon>
                        </template>
                        {{ entry.text }}
                    </v-list-item>
                </v-list>

                <p class="text-body-2 text-medium-emphasis mt-4 mb-0">
                    Revisit these instructions anytime via the
                    <v-icon size="small">
                        mdi-help
                    </v-icon> button in the bottom
                    right.
                </p>
            </v-card-text>

            <v-divider />

            <v-card-actions>
                <v-checkbox
                    :model-value="dontShow"
                    label="Don't show this message again"
                    density="compact"
                    hide-details
                    @update:model-value="toggleDontShow"
                />
                <v-spacer />
                <v-btn
                    color="secondary"
                    variant="text"
                    @click="open = false"
                >
                    Close
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<style scoped>
.help-fab {
    position: absolute;
    bottom: 16px;
    right: 16px;
    z-index: 1100;
}

.wrap-list :deep(.v-list-item) {
    min-height: unset;
    padding-block: 6px;
}
.wrap-list :deep(.v-list-item__content) {
    white-space: normal;
}
.wrap-list :deep(.v-list-item__prepend) {
    align-self: flex-start;
    padding-top: 2px;
}

.basics-list {
    margin: 0;
    padding-left: 1.2em;
}
.basics-list li {
    margin-bottom: 6px;
}

.key {
    display: inline-block;
    padding: 1px 7px;
    margin: 0 1px;
    border-radius: 4px;
    background: rgba(var(--v-theme-on-surface), 0.08);
    border: 1px solid rgba(var(--v-theme-on-surface), 0.25);
    border-bottom-width: 2px;
    font-family: "Roboto Mono", ui-monospace, monospace;
    font-size: 0.82em;
    font-weight: 600;
    letter-spacing: 0.02em;
    line-height: 1.6;
}
</style>
