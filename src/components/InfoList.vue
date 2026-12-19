<script setup>
import { useHelp } from "../composables/useHelp";

// Drawer links into the Help dialog's About and Known issues tabs.
const { openHelp } = useHelp();
</script>

<template>
    <v-list density="compact">
        <v-list-item
            title="Help"
            prepend-icon="mdi-help-circle-outline"
            @click="openHelp('basics')"
        />
        <v-list-item
            title="About/Disclaimers"
            prepend-icon="mdi-information-outline"
            @click="openHelp('about')"
        />
        <v-list-item
            title="Known Issues"
            prepend-icon="mdi-alert-outline"
            @click="openHelp('issues')"
        />
    </v-list>
</template>
