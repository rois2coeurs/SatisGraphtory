<script setup>
import { computed } from 'vue';
import { useDatabaseStore } from '../stores/database';
import { buildRecipeNodePayload } from '../graph/nodePayloads';
import RecipeSummary from './RecipeSummary.vue';

const emit = defineEmits(['add-node']);

const db = useDatabaseStore();
const machineGroups = computed(() => db.machinesByClass);

function addRecipe(recipe) {
    emit('add-node', buildRecipeNodePayload(recipe, db.tables));
}
</script>

<template>
    <v-list density="compact">
        <v-list-subheader>Nodes</v-list-subheader>
        <v-list-item
            v-for="group in machineGroups"
            :key="group.name"
            :title="group.plural"
        >
            <template #prepend>
                <v-avatar
                    size="24"
                    rounded="0"
                >
                    <v-img
                        :src="group.icon"
                        :alt="group.name"
                    />
                </v-avatar>
            </template>

            <v-menu
                activator="parent"
                location="end"
                :close-on-content-click="true"
            >
                <v-list
                    density="compact"
                    class="recipe-flyout"
                >
                    <v-list-item
                        v-for="recipe in group.recipes"
                        :key="recipe.id"
                        @click="addRecipe(recipe)"
                    >
                        <template #prepend>
                            <v-avatar
                                size="20"
                                rounded="0"
                            >
                                <v-img
                                    :src="recipe.item.icon"
                                    :alt="recipe.item.name"
                                />
                            </v-avatar>
                        </template>
                        <div>{{ recipe.name }}</div>
                        <div
                            v-if="recipe.name !== recipe.item.name"
                            class="text-caption text-medium-emphasis"
                        >
                            Makes {{ recipe.item.name }}
                        </div>
                        <RecipeSummary
                            :recipe="recipe"
                            class="mt-1"
                        />
                    </v-list-item>
                </v-list>
            </v-menu>
        </v-list-item>
    </v-list>
</template>

<style scoped>
.recipe-flyout :deep(.v-list-item) {
  min-height: unset;
  padding-block: 8px;
}
</style>
