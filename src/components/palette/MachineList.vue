<script setup>
import { computed } from 'vue';
import { useDatabaseStore } from '../../stores/database';
import ItemIcon from '../common/ItemIcon.vue';
import PaletteEntry from './PaletteEntry.vue';
import { groupRecipes } from './recipeGroups';
import { usePalette } from '../../composables/usePalette';

// Machines of the palette: one expandable group per machine, its standard
// recipes first, then the alternates, then (behind a toggle) the event and
// alien ones.
const db = useDatabaseStore();
const { openGroups, specialShown } = usePalette();

const machineGroups = computed(() => db.machinesByClass.map((group) => ({
    ...group,
    ...groupRecipes(group.recipes),
})));

function toggleSpecial(name) {
    const shown = specialShown.value;
    specialShown.value = shown.includes(name) ? shown.filter((n) => n !== name) : [...shown, name];
}
</script>

<template>
    <v-list
        v-model:opened="openGroups"
        density="compact"
        class="machine-list"
    >
        <v-list-subheader>Machines</v-list-subheader>
        <v-list-group
            v-for="group in machineGroups"
            :key="group.name"
            :value="group.name"
        >
            <template #activator="{ props }">
                <v-list-item
                    v-bind="props"
                    :title="group.plural"
                >
                    <template #prepend>
                        <ItemIcon
                            :src="group.icon"
                            :alt="group.name"
                            :size="24"
                        />
                    </template>
                </v-list-item>
            </template>

            <PaletteEntry
                v-for="recipe in group.standard"
                :key="recipe.id"
                kind="recipe"
                :data="recipe"
            />

            <template v-if="group.alternate.length">
                <div class="group-label">
                    Alternate · {{ group.alternate.length }}
                </div>
                <PaletteEntry
                    v-for="recipe in group.alternate"
                    :key="recipe.id"
                    kind="recipe"
                    :data="recipe"
                />
            </template>

            <template v-if="group.special.length">
                <v-list-item
                    class="special-toggle text-medium-emphasis"
                    :append-icon="specialShown.includes(group.name) ? 'mdi-chevron-up' : 'mdi-chevron-down'"
                    :aria-expanded="specialShown.includes(group.name)"
                    @click="toggleSpecial(group.name)"
                >
                    Event &amp; alien · {{ group.special.length }}
                </v-list-item>
                <template v-if="specialShown.includes(group.name)">
                    <PaletteEntry
                        v-for="recipe in group.special"
                        :key="recipe.id"
                        kind="recipe"
                        :data="recipe"
                    />
                </template>
            </template>
        </v-list-group>
    </v-list>
</template>

<style scoped>
/* Recipes use the full drawer width instead of Vuetify's nested indent. */
.machine-list :deep(.v-list-group__items) {
  --indent-padding: 0px;
  background: rgba(var(--v-theme-on-surface), 0.03);
}
.group-label,
.special-toggle {
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.group-label {
  padding: 10px 16px 2px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.special-toggle {
  min-height: 36px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
</style>
