import { defineConfig } from 'vite';

// The repository homepage is the APK download. Capacitor builds only the game.
export default defineConfig({
  root: 'src',
  publicDir: '../public',
  build: { outDir: '../dist', emptyOutDir: true },
});
