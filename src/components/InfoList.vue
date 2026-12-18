<script setup>
import { ref } from "vue";
import TitledDialog from "./common/TitledDialog.vue";

const aboutOpen = ref(false);
const issuesOpen = ref(false);

const credits = [
    { name: "Alex", sub: "Original creator", username: "tehalexf" },
    {
        name: "Adam",
        sub: "Original creator · @thinkaliker",
        username: "thinkaliker",
    },
    { name: "rois2coeurs", sub: "Vue rewrite/update", username: "rois2coeurs" },
].map((person) => ({
    ...person,
    href: `https://github.com/${person.username}`,
    avatar: `https://github.com/${person.username}.png?size=80`,
}));

const knownIssues = [
    "Resource nodes do not have purities displayed on the graph.",
    "No option yet to hide belt and factory numbers.",
];
</script>

<template>
    <v-list density="compact">
        <v-list-item
            title="About/Disclaimers"
            @click="aboutOpen = true"
        >
            <template #prepend>
                <v-icon>mdi-information-outline</v-icon>
            </template>
        </v-list-item>
        <v-list-item
            title="Known Issues"
            @click="issuesOpen = true"
        >
            <template #prepend>
                <v-icon>mdi-alert-outline</v-icon>
            </template>
        </v-list-item>
    </v-list>

    <TitledDialog
        v-model="aboutOpen"
        title="About/Disclaimers"
        icon="mdi-information-outline"
        color="primary"
        max-width="480"
    >
        <v-card-text class="pa-0">
            <v-list
                lines="two"
                density="compact"
            >
                <v-list-item
                    v-for="person in credits"
                    :key="person.name"
                    :href="person.href"
                    target="_blank"
                    rel="noopener"
                    :title="person.name"
                    :subtitle="person.sub"
                >
                    <template #prepend>
                        <v-avatar
                            color="primary"
                            variant="tonal"
                        >
                            <v-img
                                :src="person.avatar"
                                :alt="person.name"
                            >
                                <template #error>
                                    <v-icon>mdi-account</v-icon>
                                </template>
                            </v-img>
                        </v-avatar>
                    </template>
                    <template #append>
                        <v-icon
                            size="small"
                            color="medium-emphasis"
                        >
                            mdi-open-in-new
                        </v-icon>
                    </template>
                </v-list-item>
            </v-list>

            <v-divider />

            <div class="pa-4 text-body-2 text-medium-emphasis">
                <p class="mb-2">
                    Not officially affiliated with Satisfactory, Coffee
                    Stain Studios AB, or THQ Nordic AB.
                </p>
                <p class="mb-2">
                    Item/building/recipe icons sourced from the community
                    project
                    <em>greeny/SatisfactoryTools</em>.
                </p>
                <p class="mb-0">
                    This build is an unofficial rewrite/update, in Vue, of
                    the original SatisGraphtory, with game data regenerated
                    from the game's own files rather than the original 2019
                    dataset.
                </p>
            </div>
        </v-card-text>
    </TitledDialog>

    <TitledDialog
        v-model="issuesOpen"
        title="Known Issues"
        icon="mdi-alert-outline"
        color="warning"
        max-width="480"
    >
        <v-list
            density="comfortable"
            class="wrap-list"
        >
            <v-list-item
                v-for="issue in knownIssues"
                :key="issue"
            >
                <template #prepend>
                    <v-icon color="warning">
                        mdi-circle-small
                    </v-icon>
                </template>
                {{ issue }}
            </v-list-item>
        </v-list>
    </TitledDialog>
</template>

<style scoped>
.wrap-list :deep(.v-list-item) {
    min-height: unset;
    padding-block: 6px;
}
.wrap-list :deep(.v-list-item__content) {
    white-space: normal;
}
.wrap-list :deep(.v-list-item__prepend) {
    align-self: flex-start;
    padding-top: 2px;
}
</style>
