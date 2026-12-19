import { ref } from 'vue';
import { useTheme } from 'vuetify';
import { localStore, safeGetMigrated, safeSet } from '../safeStorage';
import { LEGACY_NIGHT_MODE_KEY, NIGHT_MODE_KEY } from '../storageKeys';

const THEME_BY_MODE = { dark: 'satisDark', light: 'satisLight' };

// Shared by every caller, so the app bar menu and App.vue see the same mode.
let night = null;

// Day/night toggle: persists the choice in localStorage and maps it to the
// Vuetify theme. Must be called from a component's setup().
export function useNightMode() {
    if (!night) {
        night = ref(safeGetMigrated(localStore, NIGHT_MODE_KEY, LEGACY_NIGHT_MODE_KEY) === 'dark' ? 'dark' : 'light');
        safeSet(localStore, NIGHT_MODE_KEY, night.value);
    }
    const theme = useTheme();
    const applyTheme = () => {
        theme.change(THEME_BY_MODE[night.value]);
    };
    applyTheme();

    function toggleNight() {
        night.value = night.value === 'dark' ? 'light' : 'dark';
        safeSet(localStore, NIGHT_MODE_KEY, night.value);
        applyTheme();
    }

    return { night, toggleNight };
}
