<script setup>
import { FORMAT_LEGEND, STATUS_LEGEND } from "../../graph/render/legend";
import TitledDialog from "../common/TitledDialog.vue";
import { useHelp } from "../../composables/useHelp";

// The full help: basics, legend, about and known issues, one tab each.
// Never opened automatically (the first visit gets the quick start).
const { helpOpen, helpTab, quickStartOpen, openShortcuts } = useHelp();

const tabs = [
    { value: "basics", title: "Basics" },
    { value: "legend", title: "Legend" },
    { value: "about", title: "About" },
    { value: "issues", title: "Issues" },
];

const basics = [
    {
        icon: "mdi-factory",
        text: "Add machines from the palette on the left (≡ on small screens), or search them with Ctrl+K.",
    },
    {
        icon: "mdi-ray-start-arrow",
        text: "Drag the green arrow on a machine's right edge (shown on hover) to another machine to add a belt, or Shift-drag from the machine. A machine with a byproduct has one handle per output: drag the one showing the item the belt should carry. Without a mouse, turn on Connect (C) in the canvas controls and tap two machines. On a touch screen, hold a finger on a machine or belt for its menu.",
    },
    {
        icon: "mdi-tune-variant",
        text: "Select a machine to set its tier, overclock or output per minute. Alt+wheel on a machine changes its overclock.",
    },
    {
        icon: "mdi-magnify-plus-outline",
        text: "The mouse wheel zooms; F fits the whole graph in view.",
    },
    {
        icon: "mdi-folder-outline",
        text: "Schematics are saved automatically in this browser; switch or create them from the folder menu.",
    },
    {
        icon: "mdi-share-variant",
        text: "Share creates a link that opens a copy of the current schematic.",
    },
];

// status colours and glyphs of the canvas (shared with its legend card)
const legend = [...STATUS_LEGEND, ...FORMAT_LEGEND];

const credits = [
    { name: "Alex", sub: "Original creator", username: "tehalexf" },
    {
        name: "Adam",
        sub: "Original creator · @thinkaliker",
        username: "thinkaliker",
    },
    { name: "rois2coeurs", sub: "Vue rewrite/update", username: "rois2coeurs" },
].map((person) => ({
    ...person,
    href: `https://github.com/${person.username}`,
    avatar: `https://github.com/${person.username}.png?size=80`,
}));

const knownIssues = [
    "Resource nodes do not have purities displayed on the graph.",
    "No option yet to hide belt and factory numbers.",
];

function showQuickStart() {
    helpOpen.value = false;
    quickStartOpen.value = true;
}
</script>

<template>
    <TitledDialog
        v-model="helpOpen"
        title="Help"
        icon="mdi-help-circle-outline"
        color="secondary"
        max-width="560"
        scrollable
    >
        <v-tabs
            v-model="helpTab"
            class="help-tabs"
            color="secondary"
            density="compact"
            grow
        >
            <v-tab
                v-for="tab in tabs"
                :key="tab.value"
                :value="tab.value"
            >
                {{ tab.title }}
            </v-tab>
        </v-tabs>
        <v-divider />

        <v-card-text class="help-body">
            <v-window v-model="helpTab">
                <v-window-item value="basics">
                    <p class="text-body-1">
                        SatisGraphtory plans and balances factories for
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
                    <v-list
                        density="compact"
                        class="pa-0 mt-3 wrap-list"
                    >
                        <v-list-item
                            v-for="entry in basics"
                            :key="entry.text"
                        >
                            <template #prepend>
                                <v-icon color="secondary">
                                    {{ entry.icon }}
                                </v-icon>
                            </template>
                            {{ entry.text }}
                        </v-list-item>
                    </v-list>
                </v-window-item>

                <v-window-item value="legend">
                    <p class="text-body-2 text-medium-emphasis mb-2">
                        Colours, glyphs and numbers on the canvas:
                    </p>
                    <v-list
                        density="compact"
                        class="pa-0 wrap-list"
                    >
                        <v-list-item
                            v-for="entry in legend"
                            :key="entry.text"
                        >
                            <template #prepend>
                                <span
                                    class="legend-symbol"
                                    :style="entry.color ? { color: entry.color } : null"
                                >{{ entry.color ? (entry.glyph || "●") : entry.symbol }}</span>
                            </template>
                            {{ entry.text }}
                        </v-list-item>
                    </v-list>
                </v-window-item>

                <v-window-item value="about">
                    <v-list
                        lines="two"
                        density="compact"
                        class="pa-0"
                    >
                        <v-list-item
                            v-for="person in credits"
                            :key="person.name"
                            :href="person.href"
                            target="_blank"
                            rel="noopener"
                            :title="person.name"
                            :subtitle="person.sub"
                        >
                            <template #prepend>
                                <v-avatar
                                    color="primary"
                                    variant="tonal"
                                >
                                    <v-img
                                        :src="person.avatar"
                                        :alt="person.name"
                                    >
                                        <template #error>
                                            <v-icon>mdi-account</v-icon>
                                        </template>
                                    </v-img>
                                </v-avatar>
                            </template>
                            <template #append>
                                <v-icon
                                    size="small"
                                    color="medium-emphasis"
                                >
                                    mdi-open-in-new
                                </v-icon>
                            </template>
                        </v-list-item>
                    </v-list>
                    <div class="text-body-2 text-medium-emphasis mt-3">
                        <p class="mb-2">
                            Not officially affiliated with Satisfactory, Coffee
                            Stain Studios AB, or THQ Nordic AB.
                        </p>
                        <p class="mb-2">
                            Item/building/recipe icons sourced from the community
                            project
                            <em>greeny/SatisfactoryTools</em>.
                        </p>
                        <p class="mb-0">
                            This build is an unofficial rewrite/update, in Vue, of
                            the original SatisGraphtory, with game data regenerated
                            from the game's own files rather than the original 2019
                            dataset.
                        </p>
                    </div>
                </v-window-item>

                <v-window-item value="issues">
                    <v-list
                        density="comfortable"
                        class="pa-0 wrap-list"
                    >
                        <v-list-item
                            v-for="issue in knownIssues"
                            :key="issue"
                        >
                            <template #prepend>
                                <v-icon color="warning">
                                    mdi-alert-outline
                                </v-icon>
                            </template>
                            {{ issue }}
                        </v-list-item>
                    </v-list>
                </v-window-item>
            </v-window>
        </v-card-text>

        <v-divider />

        <v-card-actions>
            <v-btn
                variant="text"
                prepend-icon="mdi-keyboard-outline"
                @click="openShortcuts"
            >
                Shortcuts
            </v-btn>
            <v-btn
                variant="text"
                prepend-icon="mdi-school-outline"
                @click="showQuickStart"
            >
                Quick start
            </v-btn>
        </v-card-actions>
    </TitledDialog>
</template>

<style scoped>
.legend-symbol {
    display: inline-block;
    min-width: 56px;
    margin-right: 8px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}
/* four tabs must fit a phone */
.help-tabs :deep(.v-tab.v-tab.v-btn) {
    min-width: 0;
    padding-inline: 8px;
}
.help-body {
    min-height: 260px;
}
</style>
