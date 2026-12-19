<script setup>
import { onMounted, ref } from "vue";
import { createGraphEngine } from "../graph/createGraphEngine";

const props = defineProps({
    // returns the game data tables
    tables: { type: Function, required: true },
    // graph document loaded on mount
    initialGraph: { type: Object, default: null },
});

const engine = createGraphEngine({
    tables: props.tables,
    initialGraph: props.initialGraph,
});

const svgEl = ref(null);

defineExpose({ engine });

onMounted(() => {
    engine.mount(svgEl.value);
});
</script>

<template>
    <svg
        id="mainRender"
        ref="svgEl"
        class="graph-svg-root"
    />
</template>

<style scoped>
.graph-svg-root {
    width: 100%;
    height: 100%;
    flex: 1 1 auto;
    display: block;
}
</style>
