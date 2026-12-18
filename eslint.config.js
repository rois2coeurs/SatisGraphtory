import js from '@eslint/js';
import pluginVue from 'eslint-plugin-vue';
import stylistic from '@stylistic/eslint-plugin';
import globals from 'globals';

export default [
    {
        ignores: ['dist/**', 'node_modules/**', 'public/**', '.claude/**'],
    },
    js.configs.recommended,
    ...pluginVue.configs['flat/recommended'],
    {
        files: ['src/**'],
        languageOptions: {
            globals: globals.browser,
        },
    },
    {
        files: ['*.config.js', 'tools/**/*.{js,mjs,cjs}'],
        languageOptions: {
            globals: globals.node,
        },
    },
    {
        plugins: {
            '@stylistic': stylistic,
        },
        rules: {
            'no-unused-vars': [
                'error',
                {
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_',
                    caughtErrorsIgnorePattern: '^_',
                },
            ],
            'no-constant-condition': ['error', { checkLoops: false }],
            '@stylistic/indent': ['error', 4],
            '@stylistic/max-len': [
                'error',
                {
                    code: 120,
                    tabWidth: 4,
                    ignoreUrls: true,
                    ignoreStrings: true,
                    ignoreTemplateLiterals: true,
                    ignoreRegExpLiterals: true,
                    ignoreComments: true,
                },
            ],
            'vue/html-indent': ['error', 4],
            'vue/script-indent': ['error', 4, { baseIndent: 0 }],
            'vue/max-len': [
                'error',
                {
                    code: 120,
                    template: 120,
                    tabWidth: 4,
                    ignoreUrls: true,
                    ignoreStrings: true,
                    ignoreTemplateLiterals: true,
                    ignoreRegExpLiterals: true,
                    ignoreComments: true,
                    ignoreHTMLAttributeValues: true,
                },
            ],
        },
    },
    {
        files: ['**/*.vue'],
        rules: {
            '@stylistic/indent': 'off',
        },
    },
];
