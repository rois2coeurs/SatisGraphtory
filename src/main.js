import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createVuetify } from 'vuetify';
import 'vuetify/styles';
import '@mdi/font/css/materialdesignicons.css';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import './assets/app.css';

import App from './App.vue';

// Orange brand bar with black text: white on #FF9100 is 2.2:1, black 9.5:1
// (WCAG AA needs 4.5:1). `canvas` is the graph background (app.css).
const vuetify = createVuetify({
    theme: {
        defaultTheme: 'satisLight',
        themes: {
            satisLight: {
                dark: false,
                colors: { primary: '#FF9100', secondary: '#FF3D00', 'on-primary': '#000000', canvas: '#E3E3E3' },
            },
            satisDark: {
                dark: true,
                colors: { primary: '#FF9100', secondary: '#FF3D00', 'on-primary': '#000000', canvas: '#333333' },
            },
        },
    },
});

createApp(App)
    .use(createPinia())
    .use(vuetify)
    .mount('#app');
