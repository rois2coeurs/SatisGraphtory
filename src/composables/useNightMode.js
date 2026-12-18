import { ref } from 'vue';
import { useTheme } from 'vuetify';

const THEME_BY_MODE = { dark: 'satisDark', light: 'satisLight' };

// Day/night toggle: persists the choice in localStorage and maps it to the
// Vuetify theme. Must be called from a component's setup().
export function useNightMode() {
    const night = ref(window.localStorage.getItem('nightMode') === 'dark' ? 'dark' : 'light');
    window.localStorage.setItem('nightMode', night.value);
    const theme = useTheme();
    const applyTheme = () => {
        theme.global.name.value = THEME_BY_MODE[night.value];
    };
    applyTheme();

    function toggleNight() {
        night.value = night.value === 'dark' ? 'light' : 'dark';
        window.localStorage.setItem('nightMode', night.value);
        applyTheme();
    }

    return { night, toggleNight };
}
