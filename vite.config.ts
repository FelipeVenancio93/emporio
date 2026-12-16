import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Rutas relativas: el mismo build sirve en GitHub Pages (subcarpeta) y en itch.io.
  base: './',
  build: {
    target: 'es2022',
  },
  server: {
    port: 5199,
    strictPort: true,
  },
  test: {
    include: ['pruebas/**/*.test.ts'],
    environment: 'node',
  },
});
