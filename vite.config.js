import {defineConfig} from 'vite';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';

export default defineConfig({
  base: '/RE-TheProf/',
  plugins: [
    {
      // AGENTS.md at the site root: part B of Run it tells an agent to read it from this URL
      name: 'agents-md',
      generateBundle() {
        this.emitFile({type: 'asset', fileName: 'AGENTS.md', source: readFileSync(resolve(import.meta.dirname, 'AGENTS.md'), 'utf8')});
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        doraemon: resolve(import.meta.dirname, 'doraemon/index.html'),
      },
    },
  },
});
