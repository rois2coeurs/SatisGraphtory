<script setup>
import { onMounted } from "vue";
import { createGraphEngine } from "../graph/createGraphEngine";

const props = defineProps({
    parentAccessor: { type: Object, required: true },
});

const engine = createGraphEngine(props.parentAccessor);

defineExpose({ engine });

onMounted(() => {
    engine.mount();
});
</script>

<template>
    <svg
        id="mainRender"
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
