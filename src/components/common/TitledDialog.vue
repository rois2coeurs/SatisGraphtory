<script setup>
// Dialog with a coloured toolbar header (icon + title + close button).
// The default slot is rendered inside the v-card, below the toolbar.
const open = defineModel({ type: Boolean, default: false });

defineProps({
    title: { type: String, required: true },
    icon: { type: String, default: undefined },
    color: { type: String, default: 'primary' },
    maxWidth: { type: [Number, String], default: undefined },
    // keep the toolbar (and v-card-actions) in place while v-card-text scrolls
    scrollable: { type: Boolean, default: false },
});
</script>

<template>
    <v-dialog
        v-model="open"
        :max-width="maxWidth"
        :scrollable="scrollable"
    >
        <v-card>
            <v-toolbar
                :color="color"
                density="comfortable"
            >
                <v-icon
                    v-if="icon"
                    class="ml-4 mr-2"
                >
                    {{ icon }}
                </v-icon>
                <v-toolbar-title>{{ title }}</v-toolbar-title>
                <v-btn
                    v-tooltip:bottom="'Close'"
                    icon
                    variant="text"
                    aria-label="Close"
                    @click="open = false"
                >
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-toolbar>

            <slot />
        </v-card>
    </v-dialog>
</template>
