// npm run course [-- --config path/to/course.json]
// Builds the course page's data from my-course/: text + concepts + figure (Python), then the
// semantic-search embeddings (Node), then verifies the result. Finds Python on any OS.
import {spawnSync} from 'node:child_process';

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
step('materials, concepts, figure', py, ['tools/course/build.py', ...args]);
step('semantic search embeddings', process.execPath, ['tools/embed.mjs', 'public/course-data']);
step('check', py, ['tools/course/build.py', '--check']);
