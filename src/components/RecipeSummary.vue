<script setup>
import ItemIcon from './common/ItemIcon.vue';

defineProps({
    recipe: { type: Object, required: true },
});
</script>

<template>
    <div class="recipe-summary">
        <template
            v-for="(input, index) in recipe.inputs"
            :key="input.item.id"
        >
            <span
                v-if="index > 0"
                class="op"
            >+</span>
            <ItemIcon
                :src="input.item.icon"
                :alt="input.item.name"
                :size="16"
            />
            <span class="qty">{{ input.quantity }}</span>
        </template>
        <span class="op">=</span>
        <ItemIcon
            :src="recipe.item.icon"
            :alt="recipe.item.name"
            :size="16"
        />
        <span class="qty">{{ recipe.quantity }}</span>
    </div>
</template>

<style scoped>
.recipe-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
}
.qty {
  font-size: 0.72em;
  margin-right: 4px;
  color: rgba(var(--v-theme-on-surface), 0.7);
}
.op {
  font-size: 0.72em;
  margin: 0 1px;
  opacity: 0.6;
}
</style>
