import {defineConfig} from 'vite';
import {resolve} from 'node:path';

export default defineConfig({
  base: '/RE-TheProf/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        doraemon: resolve(import.meta.dirname, 'doraemon/index.html'),
        course: resolve(import.meta.dirname, 'course/index.html'),
      },
    },
  },
});
