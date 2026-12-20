<script setup>
import { computed, nextTick, watch } from 'vue';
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
// a belt or pipe (right-click on a link), when the menu isn't for a node
const link = computed(() => contextMenu.value ? contextMenu.value.link : null);
// what the tier and delete items act on
const subject = computed(() => node.value || link.value);
const linkKind = computed(() =>
    link.value && link.value.instance && link.value.instance.transport_type === 'pipe' ? 'Pipe' : 'Belt');
const target = computed(() => contextMenu.value ? [contextMenu.value.x, contextMenu.value.y] : [0, 0]);

const open = computed({
    get: () => !!contextMenu.value,
    set: (value) => {
        if (!value) engine.closeContextMenu();
    },
});

// Opened from the keyboard (Menu key, Shift+F10 on a focused node): the
// first item takes the focus (arrows move through the items), and the
// node gets it back when the menu closes.
watch(contextMenu, async (menu, previous) => {
    if (menu && menu.keyboard) {
        await nextTick();
        // the menu content is teleported and appears on the next frame
        setTimeout(() => {
            const item = document.querySelector('.node-context-menu .v-list-item:not(.v-list-item--disabled)');
            if (item) item.focus();
        }, 50);
    } else if (!menu && previous && previous.keyboard && previous.node) {
        engine.focusNode(previous.node);
    }
});

const canUpgrade = computed(() => !!subject.value && can_upgrade_tier(subject.value));
const canDowngrade = computed(() => !!subject.value && can_downgrade_tier(subject.value));
const isStorage = computed(() => isStorageNode(node.value));
const isSource = computed(() => isStorageSource(node.value));

// Run `action(subject)` on the menu's node or link, then close the menu.
function act(action) {
    action(subject.value);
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
    act(node.value ? engine.deleteNode : engine.deleteLink);
}
</script>

<template>
    <v-menu
        v-model="open"
        :target="target"
        location-strategy="connected"
        location="bottom start"
        content-class="node-context-menu"
    >
        <v-list
            v-if="subject"
            density="compact"
        >
            <v-list-subheader v-if="link">
                {{ link.instance ? link.instance.name : linkKind }}
            </v-list-subheader>
            <template v-if="node">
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
            </template>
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
                {{ link ? `Delete ${linkKind.toLowerCase()}` : 'Delete' }}
            </v-list-item>
        </v-list>
    </v-menu>
</template>
