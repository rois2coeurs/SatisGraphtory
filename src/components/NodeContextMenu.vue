<script setup>
import { computed } from 'vue';
import { adjacentTier, can_downgrade_tier, can_upgrade_tier } from '../graph/nodeActions';
import {
    STORAGE_MODE_SINK,
    STORAGE_MODE_SOURCE,
    isStorageNode,
    isStorageSource,
} from '../graph/storage';
import { useEngine } from '../composables/useEngine';

const engine = useEngine();

const contextMenu = computed(() => engine.state.contextMenu);
const node = computed(() => contextMenu.value ? contextMenu.value.node : null);
const target = computed(() => contextMenu.value ? [contextMenu.value.x, contextMenu.value.y] : [0, 0]);

const open = computed({
    get: () => !!contextMenu.value,
    set: (value) => {
        if (!value) engine.closeContextMenu();
    },
});

const canUpgrade = computed(() => !!node.value && can_upgrade_tier(node.value));
const canDowngrade = computed(() => !!node.value && can_downgrade_tier(node.value));
const isStorage = computed(() => isStorageNode(node.value));
const isSource = computed(() => isStorageSource(node.value));

// Run `action(node)` on the menu's node, then close the menu.
function act(action) {
    action(node.value);
    engine.closeContextMenu();
}

function inspect() {
    act(engine.selectNode);
}

function duplicate() {
    act(engine.duplicateNode);
}

// step: +1 upgrade, -1 downgrade
function changeTier(step) {
    act((changedNode) => {
        const instance = adjacentTier(changedNode, step);
        if (instance) engine.setNodeTier(changedNode, instance);
    });
}

function upgrade() {
    changeTier(1);
}

function downgrade() {
    changeTier(-1);
}

function storageSettings() {
    act((changedNode) => {
        // the side panel shows the selected node's storage settings
        if (engine.state.selectedNode !== changedNode) engine.selectNode(changedNode);
    });
}

function toggleStorageMode() {
    act((changedNode) => engine.setStorageConfig(changedNode, {
        mode: isSource.value ? STORAGE_MODE_SINK : STORAGE_MODE_SOURCE,
    }));
}

function remove() {
    act(engine.deleteNode);
}
</script>

<template>
    <v-menu
        v-model="open"
        :target="target"
        location-strategy="connected"
        location="bottom start"
    >
        <v-list
            v-if="node"
            density="compact"
        >
            <v-list-item @click="inspect">
                <template #prepend>
                    <v-icon>mdi-magnify</v-icon>
                </template>
                Inspect
            </v-list-item>
            <template v-if="isStorage">
                <v-list-item @click="storageSettings">
                    <template #prepend>
                        <v-icon>mdi-cog</v-icon>
                    </template>
                    Storage Settings
                </v-list-item>
                <v-list-item @click="toggleStorageMode">
                    <template #prepend>
                        <v-icon>{{ isSource ? 'mdi-tray-arrow-down' : 'mdi-tray-arrow-up' }}</v-icon>
                    </template>
                    {{ isSource ? 'Use as Sink' : 'Use as Source' }}
                </v-list-item>
            </template>
            <v-list-item @click="duplicate">
                <template #prepend>
                    <v-icon>mdi-content-copy</v-icon>
                </template>
                Duplicate
            </v-list-item>
            <v-list-item
                :disabled="!canUpgrade"
                @click="upgrade"
            >
                <template #prepend>
                    <v-icon>mdi-chevron-up</v-icon>
                </template>
                Upgrade Tier
            </v-list-item>
            <v-list-item
                :disabled="!canDowngrade"
                @click="downgrade"
            >
                <template #prepend>
                    <v-icon>mdi-chevron-down</v-icon>
                </template>
                Downgrade Tier
            </v-list-item>
            <v-divider />
            <v-list-item @click="remove">
                <template #prepend>
                    <v-icon color="error">
                        mdi-delete
                    </v-icon>
                </template>
                Delete
            </v-list-item>
        </v-list>
    </v-menu>
</template>
