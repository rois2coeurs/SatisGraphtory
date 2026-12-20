import { computed, ref } from 'vue';
import { localStore, safeGet, safeSet } from '../safeStorage';
import { INSPECTOR_OPEN_KEY } from '../storageKeys';

// Open state of the inspector (components/inspector/), shared by App.vue and
// the app bar toggle. From md up it is a right-hand drawer whose open state
// is remembered; below md a bottom sheet that opens on selection and is not
// remembered.
const drawerOpen = ref(safeGet(localStore, INSPECTOR_OPEN_KEY) !== '0');
const sheetOpen = ref(false);
// True below the md breakpoint (set by App.vue).
const inspectorAsSheet = ref(false);

const open = computed({
    get: () => (inspectorAsSheet.value ? sheetOpen.value : drawerOpen.value),
    set: (value) => {
        if (inspectorAsSheet.value) {
            sheetOpen.value = !!value;
        } else {
            drawerOpen.value = !!value;
            safeSet(localStore, INSPECTOR_OPEN_KEY, value ? '1' : '0');
        }
    },
});

export function useInspector() {
    return {
        inspectorOpen: open,
        inspectorAsSheet,
        toggleInspector() {
            open.value = !open.value;
        },
        closeInspector() {
            open.value = false;
        },
        // Something got selected: show the sheet (the drawer keeps the
        // user's choice).
        revealSheet() {
            if (inspectorAsSheet.value) sheetOpen.value = true;
        },
    };
}
