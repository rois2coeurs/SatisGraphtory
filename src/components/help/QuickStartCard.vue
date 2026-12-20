<script setup>
import { useHelp } from '../../composables/useHelp';

// First-visit card: three steps to a working factory. Shown once
// (useHelp().showQuickStartOnce), reopened from the Help dialog.
const { quickStartOpen, openHelp } = useHelp();

const steps = [
    {
        icon: 'mdi-factory',
        title: 'Add a machine',
        text: 'Pick one from the palette (≡ on small screens), or press Ctrl+K to search.',
    },
    {
        icon: 'mdi-ray-start-arrow',
        title: 'Connect',
        text: 'Drag the green arrow on a machine\'s right edge to another machine to add a belt.',
    },
    {
        icon: 'mdi-tune-variant',
        title: 'Tune',
        text: 'Select a machine, then set its overclock or its output per minute.',
    },
];

function moreHelp() {
    quickStartOpen.value = false;
    openHelp('basics');
}
</script>

<template>
    <v-dialog
        v-model="quickStartOpen"
        max-width="440"
        scrollable
    >
        <v-card class="quick-start">
            <v-card-item class="pt-4">
                <v-card-title class="text-wrap">
                    Welcome to SatisGraphtory
                </v-card-title>
                <v-card-subtitle class="text-wrap">
                    Plan Satisfactory factories in three steps.
                </v-card-subtitle>
            </v-card-item>

            <v-card-text class="pt-2">
                <ol class="steps">
                    <li
                        v-for="(step, index) in steps"
                        :key="step.title"
                        class="step"
                    >
                        <v-avatar
                            color="secondary"
                            variant="tonal"
                            size="44"
                        >
                            <v-icon>{{ step.icon }}</v-icon>
                        </v-avatar>
                        <div>
                            <div class="text-subtitle-2">
                                {{ index + 1 }}. {{ step.title }}
                            </div>
                            <div class="text-body-2 text-medium-emphasis">
                                {{ step.text }}
                            </div>
                        </div>
                    </li>
                </ol>
            </v-card-text>

            <v-divider />

            <v-card-actions>
                <v-btn
                    variant="text"
                    prepend-icon="mdi-help-circle-outline"
                    @click="moreHelp"
                >
                    More help
                </v-btn>
                <v-spacer />
                <v-btn
                    color="secondary"
                    variant="flat"
                    @click="quickStartOpen = false"
                >
                    Start building
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<style scoped>
.steps {
    list-style: none;
    margin: 0;
    padding: 0;
}
.step {
    display: flex;
    align-items: center;
    gap: 16px;
    padding-block: 8px;
}
</style>
