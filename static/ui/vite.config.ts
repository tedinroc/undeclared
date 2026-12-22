import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
// `MOCK=1 vite` swaps the Forge bridge for dev/bridge.ts. A production build never contains it.
const mock = process.env.MOCK === '1';
export default defineConfig(({ command }) => ({ base: './', plugins: [react()], resolve: { alias: mock && command === 'serve' ? { '@forge/bridge': fileURLToPath(new URL('./dev/bridge.ts', import.meta.url)) } : {} }, server: { fs: { allow: ['../..'] } }, build: { outDir: 'dist', emptyOutDir: true } }));
