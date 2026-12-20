<script setup>
import ItemIcon from '../common/ItemIcon.vue';
import { useInspector } from '../../composables/useInspector';

// Top of every inspector view: an icon (or the `icon` slot), a title and a
// subtitle, and the button that hides the inspector.
defineProps({
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    // image URL shown before the title
    image: { type: String, default: undefined },
    // mdi icon shown when there is no image
    icon: { type: String, default: undefined },
});

const { closeInspector, inspectorAsSheet } = useInspector();
</script>

<template>
    <div class="inspector-header">
        <ItemIcon
            v-if="image"
            :src="image"
            :alt="title"
            :size="40"
            class="flex-shrink-0"
        />
        <v-icon
            v-else-if="icon"
            :icon="icon"
            size="32"
            color="secondary"
            class="flex-shrink-0 ma-1"
        />
        <div class="inspector-heading">
            <div
                class="inspector-title text-subtitle-1 font-weight-medium"
                :title="title"
            >
                {{ title }}
            </div>
            <div
                v-if="subtitle"
                class="inspector-subtitle text-body-2 text-medium-emphasis"
            >
                {{ subtitle }}
            </div>
            <slot />
        </div>
        <v-btn
            v-tooltip:bottom="'Hide inspector'"
            :icon="inspectorAsSheet ? 'mdi-chevron-down' : 'mdi-chevron-right'"
            aria-label="Hide inspector"
            variant="text"
            size="small"
            density="comfortable"
            class="flex-shrink-0"
            @click="closeInspector"
        />
    </div>
</template>

<style scoped>
.inspector-header {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 12px 8px 12px 16px;
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.inspector-heading {
    flex: 1 1 auto;
    min-width: 0;
}
.inspector-title {
    line-height: 1.3;
    overflow-wrap: anywhere;
}
.inspector-subtitle {
    line-height: 1.3;
}
</style>
