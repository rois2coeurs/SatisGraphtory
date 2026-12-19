<script setup>
import { onMounted } from 'vue';
import QuickStartCard from './QuickStartCard.vue';
import HelpDialog from './HelpDialog.vue';
import { useHelp } from '../../composables/useHelp';

// All help UI in one mountable piece: the help button, the first-visit quick
// start, and the Help dialog.
const { showQuickStartOnce, openHelp } = useHelp();

onMounted(showQuickStartOnce);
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
</template>

<style scoped>
.help-fab {
    position: absolute;
    bottom: 16px;
    right: 16px;
    z-index: 1100;
}
</style>
