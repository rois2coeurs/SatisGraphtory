<script setup>
import TitledDialog from '../common/TitledDialog.vue';
import { SHORTCUT_GROUPS } from './shortcuts';
import { useHelp } from '../../composables/useHelp';

// Every shortcut, grouped. Opens with "?" (HelpCenter) and from Help.
const { shortcutsOpen } = useHelp();

// Keys get a key badge; mouse gestures ("Click", "Wheel on a node") are text.
const NAMED_KEYS = new Set(['Ctrl', 'Shift', 'Alt', 'Esc', 'Delete', 'Backspace', 'Tab', 'Enter', 'Space', 'Menu', 'F10', 'Arrow keys']);
const isKey = (part) => part.length === 1 || NAMED_KEYS.has(part);
</script>

<template>
    <TitledDialog
        v-model="shortcutsOpen"
        title="Shortcuts"
        icon="mdi-keyboard-outline"
        color="secondary"
        max-width="600"
        scrollable
    >
        <v-card-text class="pt-2">
            <section
                v-for="group in SHORTCUT_GROUPS"
                :key="group.title"
            >
                <h3 class="text-overline mt-2">
                    {{ group.title }}
                </h3>
                <dl class="shortcut-list">
                    <div
                        v-for="item in group.items"
                        :key="item.label"
                        class="shortcut-row"
                    >
                        <dt class="text-body-2">
                            {{ item.label }}
                        </dt>
                        <dd class="text-body-2">
                            <template
                                v-for="(combo, c) in item.combos"
                                :key="c"
                            >
                                <span
                                    v-if="c > 0"
                                    class="text-medium-emphasis mx-1"
                                >or</span>
                                <span class="combo">
                                    <template
                                        v-for="(part, p) in combo"
                                        :key="p"
                                    >
                                        <span
                                            v-if="p > 0"
                                            class="text-medium-emphasis"
                                        >+</span>
                                        <kbd
                                            v-if="isKey(part)"
                                            class="key"
                                        >{{ part }}</kbd>
                                        <span
                                            v-else
                                            class="gesture"
                                        >{{ part }}</span>
                                    </template>
                                </span>
                            </template>
                        </dd>
                    </div>
                </dl>
            </section>
            <p class="text-caption text-medium-emphasis mt-3 mb-0">
                On a Mac, Cmd works wherever Ctrl is listed.
            </p>
        </v-card-text>
    </TitledDialog>
</template>

<style scoped>
.shortcut-list {
    margin: 0;
}
.shortcut-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    column-gap: 16px;
    row-gap: 2px;
    padding-block: 5px;
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.shortcut-row dd {
    margin: 0;
    text-align: end;
}
.combo {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    white-space: nowrap;
}
/* a mouse gesture, next to key badges */
.gesture {
    font-style: italic;
}
/* base .key style lives in app.css */
.key {
    padding: 0 6px;
    font-size: 0.8em;
    line-height: 1.7;
}
</style>
