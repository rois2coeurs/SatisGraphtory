<script setup>
import { ref, watch } from 'vue';
import { rebuildQueryParams } from '../graph/util';
import { useEngine } from '../composables/useEngine';

const engine = useEngine();

// Opened from the app bar's Share button or, on narrow screens, the ⋮ menu.
const open = defineModel({ type: Boolean, default: false });
const shareUrl = ref('');
const copied = ref(false);

function buildUrl() {
    const code = engine.buildShareCode();
    const port = window.location.port ? ':' + window.location.port : '';
    shareUrl.value = window.location.protocol + '//' + window.location.hostname + port
        + window.location.pathname + '#' + code + rebuildQueryParams();
}

watch(open, (value) => {
    if (value) buildUrl();
});

async function copyLink() {
    await navigator.clipboard.writeText(shareUrl.value);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 3000);
}
</script>

<template>
    <v-dialog
        v-model="open"
        max-width="600"
    >
        <v-card>
            <v-card-title>Share Code</v-card-title>
            <v-card-text>
                <v-text-field
                    :model-value="shareUrl"
                    label="Share Link"
                    readonly
                    spellcheck="false"
                />
                <v-btn
                    color="primary"
                    @click="copyLink"
                >
                    <v-icon start>
                        mdi-content-copy
                    </v-icon>
                    Copy
                </v-btn>
                <div
                    v-if="copied"
                    class="mt-2"
                >
                    Copied!
                </div>
            </v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn
                    variant="text"
                    @click="open = false"
                >
                    Close
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
