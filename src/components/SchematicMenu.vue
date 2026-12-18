<script setup>
import { computed, ref } from 'vue';
import { useSchematicsStore } from '../stores/schematics';

const store = useSchematicsStore();

const menuOpen = ref(false);
const nameDialog = ref(false);
const nameDialogMode = ref('new');
const nameDialogTarget = ref(null);
const nameValue = ref('');
const deleteTarget = ref(null);

const snackbarOpen = computed({
    get: () => !!store.message,
    set: (value) => {
        if (!value) store.message = null;
    },
});

function formatDate(ts) {
    return ts ? new Date(ts).toLocaleString() : '';
}

function openNew() {
    nameDialogMode.value = 'new';
    nameDialogTarget.value = null;
    nameValue.value = store.uniqueName('Untitled');
    nameDialog.value = true;
}

function openRename(item) {
    nameDialogMode.value = 'rename';
    nameDialogTarget.value = item.id;
    nameValue.value = item.name;
    nameDialog.value = true;
}

function confirmName() {
    const name = nameValue.value.trim();
    if (!name) return;
    if (nameDialogMode.value === 'new') {
        store.createSchematic(name);
        menuOpen.value = false;
    } else {
        store.rename(nameDialogTarget.value, name);
    }
    nameDialog.value = false;
}

function switchTo(item) {
    store.switchTo(item.id);
    menuOpen.value = false;
}

function confirmDelete() {
    store.remove(deleteTarget.value.id);
    deleteTarget.value = null;
}
</script>

<template>
    <v-menu
        v-model="menuOpen"
        :close-on-content-click="false"
        location="bottom"
    >
        <template #activator="{ props: activatorProps }">
            <v-btn
                variant="text"
                v-bind="activatorProps"
            >
                <v-icon start>
                    mdi-folder-outline
                </v-icon>
                <span class="schematic-name">{{ store.active ? store.active.name : 'Schematics' }}</span>
                <v-icon end>
                    mdi-menu-down
                </v-icon>
            </v-btn>
        </template>

        <v-card min-width="320">
            <v-list density="compact">
                <v-list-subheader>Saved schematics (autosaved in this browser)</v-list-subheader>
                <v-list-item
                    v-for="item in store.sorted"
                    :key="item.id"
                    :active="item.id === store.activeId"
                    color="primary"
                    :title="item.name"
                    :subtitle="formatDate(item.updatedAt)"
                    @click="switchTo(item)"
                >
                    <template #append>
                        <v-btn
                            icon="mdi-pencil"
                            size="small"
                            variant="text"
                            title="Rename"
                            @click.stop="openRename(item)"
                        />
                        <v-btn
                            icon="mdi-delete"
                            size="small"
                            variant="text"
                            title="Delete"
                            @click.stop="deleteTarget = item"
                        />
                    </template>
                </v-list-item>
            </v-list>
            <v-divider />
            <v-card-actions>
                <v-btn
                    variant="text"
                    color="primary"
                    @click="openNew"
                >
                    <v-icon start>
                        mdi-plus
                    </v-icon>
                    New schematic
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-menu>

    <v-dialog
        v-model="nameDialog"
        max-width="400"
    >
        <v-card>
            <v-card-title>{{ nameDialogMode === 'new' ? 'New Schematic' : 'Rename Schematic' }}</v-card-title>
            <v-card-text>
                <v-text-field
                    v-model="nameValue"
                    label="Name"
                    autofocus
                    hide-details
                    @keyup.enter="confirmName"
                />
            </v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn
                    variant="text"
                    @click="nameDialog = false"
                >
                    Cancel
                </v-btn>
                <v-btn
                    color="primary"
                    variant="outlined"
                    :disabled="!nameValue.trim()"
                    @click="confirmName"
                >
                    {{ nameDialogMode === 'new' ? 'Create' : 'Rename' }}
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <v-dialog
        :model-value="!!deleteTarget"
        max-width="400"
        @update:model-value="(v) => { if (!v) deleteTarget = null; }"
    >
        <v-card v-if="deleteTarget">
            <v-card-title>Delete Schematic?</v-card-title>
            <v-card-text>"{{ deleteTarget.name }}" will be permanently removed from this browser.</v-card-text>
            <v-card-actions>
                <v-spacer />
                <v-btn
                    variant="text"
                    @click="deleteTarget = null"
                >
                    Cancel
                </v-btn>
                <v-btn
                    color="secondary"
                    variant="outlined"
                    @click="confirmDelete"
                >
                    <v-icon start>
                        mdi-delete
                    </v-icon>
                    Delete
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <v-snackbar
        :model-value="store.conflict"
        timeout="-1"
        color="warning"
        multi-line
    >
        This schematic was changed in another tab. Autosave is paused until you choose which version to keep.
        <template #actions>
            <v-btn
                variant="text"
                @click="store.resolveConflict('reload')"
            >
                Load theirs
            </v-btn>
            <v-btn
                variant="text"
                @click="store.resolveConflict('overwrite')"
            >
                Keep mine
            </v-btn>
            <v-btn
                variant="text"
                @click="store.resolveConflict('copy')"
            >
                Save as copy
            </v-btn>
        </template>
    </v-snackbar>

    <v-snackbar
        v-if="!store.conflict"
        :key="store.message ? store.message.key : 0"
        v-model="snackbarOpen"
        :color="store.message ? store.message.color : undefined"
        timeout="5000"
    >
        {{ store.message ? store.message.text : '' }}
    </v-snackbar>
</template>

<style scoped>
.schematic-name {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
