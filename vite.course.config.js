// Your own showcase page, and nothing else: course/index.html becomes my-site/index.html, with the
// data that  npm run course  staged in .course-build/public/. base './' makes the folder work at any
// address (a GitHub Pages project URL, a custom domain, a subfolder).
import {defineConfig} from 'vite';
import {resolve} from 'node:path';

const here = import.meta.dirname;
export default defineConfig({
  root: resolve(here, 'course'),
  base: './',
  publicDir: resolve(here, '.course-build/public'),
  build: {
    outDir: resolve(here, 'my-site'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
  preview: {port: 4173},
  server: {fs: {allow: [here]}},
});
