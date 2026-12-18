<script setup>
// Small yes/cancel confirmation dialog. Emits `confirm` when the confirm
// button is clicked; closing (Cancel / outside click) only updates v-model.
const open = defineModel({ type: Boolean, default: false });

defineProps({
    title: { type: String, required: true },
    text: { type: String, default: '' },
    confirmText: { type: String, default: 'Confirm' },
    confirmIcon: { type: String, default: 'mdi-delete' },
    confirmColor: { type: String, default: 'secondary' },
    maxWidth: { type: [Number, String], default: 400 },
});

const emit = defineEmits(['confirm']);
</script>

<template>
    <v-dialog
        v-model="open"
        :max-width="maxWidth"
    >
        <v-card>
            <v-card-title>{{ title }}</v-card-title>
            <v-card-text>
                <slot>{{ text }}</slot>
            </v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn
                    variant="text"
                    @click="open = false"
                >
                    Cancel
                </v-btn>
                <v-btn
                    :color="confirmColor"
                    variant="outlined"
                    @click="emit('confirm')"
                >
                    <v-icon
                        v-if="confirmIcon"
                        start
                    >
                        {{ confirmIcon }}
                    </v-icon>
                    {{ confirmText }}
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
