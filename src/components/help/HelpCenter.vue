<script setup>
import { onMounted, onUnmounted } from 'vue';
import QuickStartCard from './QuickStartCard.vue';
import HelpDialog from './HelpDialog.vue';
import ShortcutsSheet from './ShortcutsSheet.vue';
import { shortcutsBlocked } from '../../graph/keyboardEvents';
import { useHelp } from '../../composables/useHelp';

// All help UI in one mountable piece: the help button, the first-visit quick
// start, the Help dialog and the keyboard shortcuts sheet ("?").
const { showQuickStartOnce, openHelp, openShortcuts } = useHelp();

function onKeydown(event) {
    if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (shortcutsBlocked()) return;
    event.preventDefault();
    openShortcuts();
}

onMounted(() => {
    showQuickStartOnce();
    window.addEventListener('keydown', onKeydown);
});
onUnmounted(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
    <v-tooltip
        text="Help"
        location="start"
    >
        <template #activator="{ props: tooltip }">
            <v-btn
                id="helpFab"
                v-bind="tooltip"
                icon
                color="secondary"
                class="help-fab"
                aria-label="Help"
                @click="openHelp()"
            >
                <v-icon>mdi-help</v-icon>
            </v-btn>
        </template>
    </v-tooltip>

    <QuickStartCard />
    <HelpDialog />
    <ShortcutsSheet />
</template>

<style scoped>
.help-fab {
    position: absolute;
    /* above the zoom controls (ZoomControls.vue) */
    bottom: 72px;
    right: 16px;
    z-index: 1100;
}
</style>
