import { ref } from 'vue';

// Open state of the left "Palette" drawer, shared so that adding a node from
// anywhere can close it when it is a temporary (mobile) drawer.
const paletteOpen = ref(true);
// True below the md breakpoint, where the palette overlays the canvas (set by
// App.vue).
const paletteTemporary = ref(false);
// Expanded palette groups (machine class names, 'miners', 'logistics') and
// machine groups showing their event and alien recipes. Kept here so they
// survive the drawer closing on mobile.
const openGroups = ref([]);
const specialShown = ref([]);

export function usePalette() {
    return {
        paletteOpen,
        paletteTemporary,
        openGroups,
        specialShown,
        togglePalette() {
            paletteOpen.value = !paletteOpen.value;
        },
        // After a node is added: get the overlay out of the way of the canvas.
        closeIfTemporary() {
            if (paletteTemporary.value) paletteOpen.value = false;
        },
    };
}
