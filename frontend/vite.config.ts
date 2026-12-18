import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  base: './',
  plugins: [tailwindcss(), svelte()],
  resolve: {
    alias: {
      '@pkgs': path.resolve(__dirname, '../packages'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, '../webapp'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
