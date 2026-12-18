import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
    plugins: [vue()],
    server: {
        port: 8090,
    },
    test: {
        // only this checkout's tests (not .claude/worktrees/*)
        include: ['tests/**/*.test.js'],
        environment: 'node',
    },
});
