import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import 'vuetify/styles';
import '@mdi/font/css/materialdesignicons.css';
import './assets/app.css';

import App from './App.vue';

const vuetify = createVuetify({
    components,
    directives,
    theme: {
        defaultTheme: 'satisLight',
        themes: {
            satisLight: {
                dark: false,
                colors: { primary: '#FF9100', secondary: '#FF3D00' },
            },
            satisDark: {
                dark: true,
                colors: { primary: '#FF9100', secondary: '#FF3D00' },
            },
        },
    },
});

createApp(App)
    .use(createPinia())
    .use(vuetify)
    .mount('#app');
