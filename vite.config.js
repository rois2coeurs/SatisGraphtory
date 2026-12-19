import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import vuetify from 'vite-plugin-vuetify';

export default defineConfig({
    // vuetify: imports only the components/directives the templates use
    plugins: [vue(), vuetify({ autoImport: true })],
    server: {
        port: 8090,
    },
    test: {
        // only this checkout's tests (not .claude/worktrees/*)
        include: ['tests/**/*.test.js'],
        environment: 'node',
    },
});
