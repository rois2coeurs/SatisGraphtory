<script setup>
import { computed } from 'vue';
import ItemIcon from './common/ItemIcon.vue';

// One-line formula: inputs → product (+ byproducts), with icons.
const props = defineProps({
    recipe: { type: Object, required: true },
});

const outputs = computed(() => [
    { item: props.recipe.item, quantity: props.recipe.quantity },
    ...(props.recipe.byproducts || []),
]);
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
        <span
            class="op"
            aria-label="makes"
        >→</span>
        <template
            v-for="(output, index) in outputs"
            :key="output.item.id"
        >
            <span
                v-if="index > 0"
                class="op"
            >+</span>
            <ItemIcon
                :src="output.item.icon"
                :alt="output.item.name"
                :size="16"
            />
            <span class="qty">{{ output.quantity }}</span>
        </template>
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
