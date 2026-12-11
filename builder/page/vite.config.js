// The page template that ships inside the RE-TheProf command (builder/template/): this folder's
// index.html built once, with no course in it. The command fills in course-data/ for each course. base './'
// makes the finished folder work at any address (a GitHub Pages project URL, a domain, a subfolder).
import {defineConfig} from 'vite';
import {resolve} from 'node:path';

const here = import.meta.dirname; // builder/page
const repo = resolve(here, '../..');
export default defineConfig({
  root: here,
  base: './',
  publicDir: resolve(repo, '.builder-stage/public'),
  build: {
    outDir: resolve(repo, 'builder/template'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
  logLevel: 'warn',
});
