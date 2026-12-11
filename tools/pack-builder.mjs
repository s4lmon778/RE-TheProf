// npm run builder:pack -> dist/re-theprof-<version>.tgz, the package behind the one-line command
//   npx -y https://s4lmon778.github.io/RE-TheProf/re-theprof-<version>.tgz
// Builds the page template (builder/page/), then packs builder/ with npm pack.
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, {stdio: 'inherit', ...opts});
  if (r.status !== 0) process.exit(r.status ?? 1);
};
const STAGE = '.builder-stage/public';
rmSync('.builder-stage', {recursive: true, force: true});
mkdirSync(STAGE, {recursive: true});
for (const f of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'logo-light.svg']) copyFileSync(join('public', f), join(STAGE, f));
run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'builder/page/vite.config.js']);
rmSync('.builder-stage', {recursive: true, force: true});
const {version} = JSON.parse(readFileSync('builder/package.json', 'utf8'));
// every place that shows the command names this version (npx caches by URL, so the URL carries it)
const stale = ['index.html', 'README.md', 'AGENTS.md', 'builder/README.md'].filter((f) => {
  const refs = readFileSync(f, 'utf8').match(/re-theprof-\d+\.\d+\.\d+\.tgz/g) || [];
  return !refs.length || refs.some((r) => r !== `re-theprof-${version}.tgz`);
});
if (stale.length) {
  console.error(`These do not name re-theprof-${version}.tgz: ${stale.join(', ')}`);
  process.exit(1);
}
mkdirSync('dist', {recursive: true});
// the package carries the repo's MIT licence (its code part; npm includes a LICENSE file by itself)
const lic = readFileSync('LICENSE', 'utf8');
writeFileSync('builder/LICENSE', 'MIT License\n\n' + lic.slice(lic.indexOf('Copyright')));
try {
  run('npm', ['pack', '--silent', '--pack-destination', '../dist'], {cwd: 'builder', shell: process.platform === 'win32'});
} finally {
  rmSync('builder/LICENSE', {force: true});
}
console.log(`packed dist/re-theprof-${version}.tgz`);
