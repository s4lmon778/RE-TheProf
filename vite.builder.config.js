// The page template that ships inside the RE-TheProf command (builder/template/): course/index.html
// built once, with no course in it. The command fills in course-data/ for each course. base './'
// makes the finished folder work at any address (a GitHub Pages project URL, a domain, a subfolder).
import {defineConfig} from 'vite';
import {resolve} from 'node:path';

const here = import.meta.dirname;
export default defineConfig({
  root: resolve(here, 'course'),
  base: './',
  publicDir: resolve(here, '.builder-stage/public'),
  build: {
    outDir: resolve(here, 'builder/template'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
  logLevel: 'warn',
});
