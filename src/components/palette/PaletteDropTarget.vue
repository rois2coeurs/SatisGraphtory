<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { isPaletteDrag, readPaletteDrop } from './paletteDrag';
import { useAddNode } from '../../composables/useAddNode';

// Makes the element it is mounted in (the canvas container) accept palette
// drags: a drop adds the node at the drop point. Shows an outline while a
// palette entry is dragged over it.
const root = ref(null);
const over = ref(false);
const { addAt } = useAddNode();
let target = null;

function onDragOver(event) {
    if (!isPaletteDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    over.value = true;
}

function onDragLeave(event) {
    if (!target.contains(event.relatedTarget)) over.value = false;
}

function onDrop(event) {
    over.value = false;
    const entryRef = readPaletteDrop(event);
    if (!entryRef) return;
    event.preventDefault();
    addAt(entryRef, [event.clientX, event.clientY]);
}

const reset = () => { over.value = false; };

onMounted(() => {
    target = root.value.parentElement;
    target.addEventListener('dragenter', onDragOver);
    target.addEventListener('dragover', onDragOver);
    target.addEventListener('dragleave', onDragLeave);
    target.addEventListener('drop', onDrop);
    window.addEventListener('dragend', reset);
});

onUnmounted(() => {
    target.removeEventListener('dragenter', onDragOver);
    target.removeEventListener('dragover', onDragOver);
    target.removeEventListener('dragleave', onDragLeave);
    target.removeEventListener('drop', onDrop);
    window.removeEventListener('dragend', reset);
});
</script>

<template>
    <div
        ref="root"
        class="palette-drop"
        :class="{ over }"
        aria-hidden="true"
    >
        <span
            v-if="over"
            class="palette-drop-label text-body-2"
        >Drop to place</span>
    </div>
</template>

<style scoped>
.palette-drop {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
}
.palette-drop.over {
  outline: 2px dashed rgb(var(--v-theme-primary));
  outline-offset: -6px;
}
.palette-drop-label {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 12px;
  border-radius: 16px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}
</style>
