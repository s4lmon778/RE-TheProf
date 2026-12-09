import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource/jetbrains-mono/400.css';
import './docs.css';
import {marked} from 'marked';
import agents from '../../AGENTS.md?raw';

const md = document.getElementById('agents-md');
md.innerHTML = marked.parse(agents);

const download = () => {
  const url = URL.createObjectURL(new Blob([agents], {type: 'text/markdown'}));
  const a = Object.assign(document.createElement('a'), {href: url, download: 'AGENTS.md'});
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
document.getElementById('dl-agents').addEventListener('click', download);
document.getElementById('dl-agents-2').addEventListener('click', download);
const copyBtn = document.getElementById('copy-agents');
copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(agents);
    copyBtn.textContent = 'Copied';
  } catch {
    copyBtn.textContent = 'Copy failed';
  }
  setTimeout(() => (copyBtn.textContent = 'Copy'), 1600);
});
