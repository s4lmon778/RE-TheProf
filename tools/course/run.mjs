// npm run course [-- --config path/to/course.json]
// Builds YOUR showcase page, and only that page, from my-course/ into my-site/:
//   1. text + concepts + figure (Python) and the semantic-search embeddings (Node), staged in
//      .course-build/public/ apart from the RE-TheProf site's own files
//   2. the page itself (Vite, vite.course.config.js) -> my-site/, a static site that works at any
//      address: open it with  npm run course:preview , then host the folder anywhere.
import {spawnSync} from 'node:child_process';
import {copyFileSync, existsSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const args = process.argv.slice(2);
const run = (cmd, a) => spawnSync(cmd, a, {stdio: 'inherit', shell: false});
const py = ['python3', 'python', 'py'].find((c) => spawnSync(c, ['--version'], {stdio: 'ignore'}).status === 0);
if (!py) {
  console.error('Python 3.10+ is needed (python3 / python / py not found).');
  process.exit(1);
}
const step = (name, cmd, a) => {
  console.log(`\n== ${name}`);
  const r = run(cmd, a);
  if (r.status !== 0) process.exit(r.status ?? 1);
};
const STAGE = '.course-build/public';
step('materials, concepts, figure', py, ['tools/course/build.py', ...args]);
step('semantic search embeddings', process.execPath, ['tools/embed.mjs', `${STAGE}/course-data`]);
step('check the data', py, ['tools/course/build.py', '--check']);
// the page's icons, and nothing else from public/
for (const f of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'logo-light.svg']) copyFileSync(join('public', f), join(STAGE, f));
step('build your page', process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.course.config.js', '--logLevel', 'warn']);
writeFileSync('my-site/.nojekyll', ''); // GitHub Pages: serve the files as they are

const size = (d) => readdirSync(d).reduce((n, f) => n + (statSync(join(d, f)).isDirectory() ? size(join(d, f)) : statSync(join(d, f)).size), 0);
if (!existsSync('my-site/index.html')) {
  console.error('my-site/index.html is missing: the page build failed.');
  process.exit(1);
}
console.log(`
Done: your page is in my-site/ (${(size('my-site') / 1e6).toFixed(1)} MB), and only your page.
  Look at it:   npm run course:preview     then open http://localhost:4173/
  Publish it:   upload the my-site/ folder to any static host (see "Publish it" on the RE-TheProf site).`);
