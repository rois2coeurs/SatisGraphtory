<script setup>
import { onMounted, onUnmounted } from 'vue';
import QuickStartCard from './QuickStartCard.vue';
import HelpDialog from './HelpDialog.vue';
import ShortcutsSheet from './ShortcutsSheet.vue';
import { shortcutsBlocked } from '../../graph/keyboardEvents';
import { useHelp } from '../../composables/useHelp';

// All help UI in one mountable piece: the first-visit quick start, the Help
// dialog and the keyboard shortcuts sheet ("?"). The app bar's ⋮ menu opens
// Help and the shortcuts (shell/AppMenu.vue).
const { showQuickStartOnce, openShortcuts } = useHelp();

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
    <QuickStartCard />
    <HelpDialog />
    <ShortcutsSheet />
</template>

