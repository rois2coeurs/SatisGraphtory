<script setup>
import InspectorHeader from './InspectorHeader.vue';

// Inspector with nothing selected. Placeholder: U07 replaces it with the
// factory summary (InspectorPanel.vue mounts it).
</script>

<template>
    <InspectorHeader
        title="Inspector"
        icon="mdi-cursor-default-click-outline"
    />
    <div class="pa-4 text-body-2 text-medium-emphasis">
        <p class="mb-2">
            Select a machine to edit it.
        </p>
        <p>
            Shift-drag on empty canvas, or Ctrl+click machines, to select several.
        </p>
    </div>
</template>
