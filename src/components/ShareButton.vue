<script setup>
import { ref } from 'vue';
import { rebuildQueryParams } from '../graph/util';

const props = defineProps({
    engine: { type: Object, required: true },
});

const open = ref(false);
const shareUrl = ref('');
const copied = ref(false);

async function openDialog() {
    shareUrl.value = 'Loading...';
    open.value = true;
    const resp = await props.engine.uploadDataWithResponse();
    const port = window.location.port ? ':' + window.location.port : '';
    shareUrl.value = window.location.protocol + '//' + window.location.hostname + port
        + window.location.pathname + '#' + resp + rebuildQueryParams();
}

async function copyLink() {
    await navigator.clipboard.writeText(shareUrl.value);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 3000);
}
</script>

<template>
    <v-btn
        variant="text"
        @click="openDialog"
    >
        <v-icon start>
            mdi-share-variant
        </v-icon>
        Share
    </v-btn>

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
