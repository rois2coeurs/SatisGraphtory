import { ref } from 'vue';
import { localStore, safeGet, safeRemove, safeSet } from '../safeStorage';
import { LEGACY_HELP_DONT_SHOW_KEY, QUICK_START_SEEN_KEY } from '../storageKeys';

// Open state of the help UI (components/help/), shared so that any component
// can open help on a given tab or the shortcuts sheet.
const quickStartOpen = ref(false);
const helpOpen = ref(false);
const helpTab = ref('basics');
const shortcutsOpen = ref(false);

// Whether the quick start was already shown on this browser. The old help
// dialog stored '1' or '0' under the legacy key on every visit, so any legacy
// value marks a returning user.
function quickStartSeen() {
    if (safeGet(localStore, QUICK_START_SEEN_KEY) !== null) return true;
    const legacy = safeGet(localStore, LEGACY_HELP_DONT_SHOW_KEY) !== null;
    if (legacy) markQuickStartSeen();
    return legacy;
}

function markQuickStartSeen() {
    if (!safeSet(localStore, QUICK_START_SEEN_KEY, '1')) {
        safeRemove(localStore, LEGACY_HELP_DONT_SHOW_KEY);
    }
}

export function useHelp() {
    return {
        quickStartOpen,
        helpOpen,
        helpTab,
        shortcutsOpen,
        // Opens the quick start on the first visit only.
        showQuickStartOnce() {
            if (quickStartSeen()) return;
            markQuickStartSeen();
            quickStartOpen.value = true;
        },
        openHelp(tab = 'basics') {
            helpTab.value = tab;
            helpOpen.value = true;
        },
        openShortcuts() {
            shortcutsOpen.value = true;
        },
    };
}
