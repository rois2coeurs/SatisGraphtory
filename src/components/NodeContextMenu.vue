<script setup>
import { computed } from 'vue';
import * as d3 from 'd3';
import {
    can_downgrade_tier,
    can_upgrade_tier,
    close_context_menu,
    delete_node,
    downgrade_node_tier,
    duplicate_node,
    updateNodeTierExternal,
    upgrade_node_tier,
} from '../graph/nodeActions';
import { selectNode } from '../graph/selection';
import {
    STORAGE_MODE_SINK,
    STORAGE_MODE_SOURCE,
    isStorageNode,
    isStorageSource,
    setStorageConfig,
} from '../graph/storage';

const props = defineProps({
    engine: { type: Object, required: true },
});

const contextMenu = computed(() => props.engine.state.contextMenu);
const node = computed(() => contextMenu.value ? contextMenu.value.node : null);
const target = computed(() => contextMenu.value ? [contextMenu.value.x, contextMenu.value.y] : [0, 0]);

const open = computed({
    get: () => !!contextMenu.value,
    set: (value) => {
        if (!value) close_context_menu(props.engine);
    },
});

const canUpgrade = computed(() => !!node.value && can_upgrade_tier(node.value));
const canDowngrade = computed(() => !!node.value && can_downgrade_tier(node.value));
const isStorage = computed(() => isStorageNode(node.value));
const isSource = computed(() => isStorageSource(node.value));

function inspect() {
    selectNode(props.engine, node.value);
    close_context_menu(props.engine);
}

function duplicate() {
    duplicate_node(node.value, props.engine);
    close_context_menu(props.engine);
}

function refreshAfterTierChange(changedNode) {
    updateNodeTierExternal(d3.select('#node-level-accessor-' + changedNode.id));
    if (props.engine.state.selectedNode === changedNode) {
        // force the (non-deep-reactive) SelectorPanel to re-read the mutated node
        props.engine.setState({ selectedNode: null });
        props.engine.setState({ selectedNode: changedNode });
    }
    props.engine.updateGraphHelper();
}

function upgrade() {
    if (upgrade_node_tier(node.value)) {
        refreshAfterTierChange(node.value);
    }
    close_context_menu(props.engine);
}

function downgrade() {
    if (downgrade_node_tier(node.value)) {
        refreshAfterTierChange(node.value);
    }
    close_context_menu(props.engine);
}

function reselect(changedNode) {
    // force the (non-deep-reactive) SelectorPanel to re-read the mutated node
    props.engine.setState({ selectedNode: null });
    props.engine.setState({ selectedNode: changedNode });
}

function storageSettings() {
    if (props.engine.state.selectedNode === node.value) {
        reselect(node.value);
    } else {
        selectNode(props.engine, node.value);
    }
    close_context_menu(props.engine);
}

function toggleStorageMode() {
    const changedNode = node.value;
    setStorageConfig(props.engine, changedNode, {
        mode: isSource.value ? STORAGE_MODE_SINK : STORAGE_MODE_SOURCE,
    });
    if (props.engine.state.selectedNode === changedNode) {
        reselect(changedNode);
    }
    close_context_menu(props.engine);
}

function remove() {
    delete_node(node.value, props.engine);
    props.engine.updateGraphHelper();
    close_context_menu(props.engine);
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
