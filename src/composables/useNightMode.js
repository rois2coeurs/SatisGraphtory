import { ref } from 'vue';
import { useTheme } from 'vuetify';
import { localStore, safeGetMigrated, safeSet } from '../safeStorage';

// Was stored under the un-namespaced 'nightMode' key before.
const NIGHT_MODE_KEY = 'satisgraphtory.nightMode';
const THEME_BY_MODE = { dark: 'satisDark', light: 'satisLight' };

// Day/night toggle: persists the choice in localStorage and maps it to the
// Vuetify theme. Must be called from a component's setup().
export function useNightMode() {
    const night = ref(safeGetMigrated(localStore, NIGHT_MODE_KEY, 'nightMode') === 'dark' ? 'dark' : 'light');
    safeSet(localStore, NIGHT_MODE_KEY, night.value);
    const theme = useTheme();
    const applyTheme = () => {
        theme.global.name.value = THEME_BY_MODE[night.value];
    };
    applyTheme();

    function toggleNight() {
        night.value = night.value === 'dark' ? 'light' : 'dark';
        safeSet(localStore, NIGHT_MODE_KEY, night.value);
        applyTheme();
    }

    return { night, toggleNight };
}
