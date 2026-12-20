import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { resolve } from 'path';
import deckIndexPlugin from './vite-plugin-deck-index.js';

const uiVersion = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string;
const buildId = process.env.GITHUB_SHA ?? process.env.GIT_SHA ?? 'local';

export default defineConfig({
    plugins: [deckIndexPlugin(), {
        name: 'ui-release-manifest',
        generateBundle() {
            this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ ui: uiVersion, build: buildId }) });
        },
    }],
    base: '/tarot/',
    define: {
        'import.meta.env.VITE_UI_BUILD': JSON.stringify(buildId),
        'import.meta.env.VITE_BUILD_TIME': JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
    },
    resolve: {
        alias: {
            '@shared': resolve(__dirname, '../shared'),
        },
    },
    build: {
        outDir: 'dist',
        sourcemap: true,
    },
    worker: {
        format: 'es',
    },
    server: {
        port: 3000,
        open: process.env.PLAYWRIGHT !== '1',
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:8787',
                changeOrigin: true,
            },
            '/piper-assets': {
                target: 'http://127.0.0.1:8788',
                changeOrigin: true,
            },
        },
    },
    test: {
        globals: true,
        environment: 'jsdom',
        exclude: ['e2e/**', 'e2e-update/**', 'node_modules/**', 'dist/**'],
    },
});
