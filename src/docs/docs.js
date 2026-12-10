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

// ------------------------------------------------------------------ pipeline strip
// One phase is always active: its keycap is pressed in, the gate after it lights, and the readout
// below says what that gate checks. The text comes from the phase list underneath, so the two
// never disagree. The loop from 08 back to 05 is one thin thread with a travelling pulse.
{
  const flow = document.querySelector('.flow');
  const keys = [...flow.querySelectorAll('.key')];
  const items = [...document.querySelectorAll('.phases > li')];
  const svg = flow.querySelector('.thread');
  const th = svg.querySelector('.th');
  const pulse = svg.querySelector('.pulse');
  const label = svg.querySelector('.th-t');
  const roN = flow.querySelector('.ro-n');
  const roT = flow.querySelector('.ro-t');
  const info = items.map((li) => ({
    name: li.querySelector('h4').textContent,
    gate: li.querySelector('.gate')?.textContent.replace(/^Gate:\s*/, ''),
  }));
  let pinned = 2;
  const show = (i) => {
    keys.forEach((k, j) => k.setAttribute('aria-pressed', String(j === i)));
    flow.querySelectorAll('.rail .gt').forEach((g, j) => g.classList.toggle('lit', j === i));
    items.forEach((li, j) => li.classList.toggle('on', j === i));
    const d = info[i];
    roN.textContent = `${keys[i].dataset.n} · ${d.name}`;
    roT.textContent = d.gate ? `Gate: ${d.gate}` : 'No gate: the traps that caught you re-weight the next run, from phase 05 on.';
  };
  keys.forEach((k, i) => {
    k.addEventListener('mouseenter', () => show(i));
    k.addEventListener('focus', () => show(i));
    k.addEventListener('click', () => {
      pinned = i;
      show(i);
    });
  });
  flow.querySelector('.rail').addEventListener('mouseleave', () => show(pinned));
  items.forEach((li, i) => li.addEventListener('mouseenter', () => show(i)));
  document.querySelector('.phases').addEventListener('mouseleave', () => show(pinned));
  show(pinned);

  // the loop thread: from under 08, dipping below the strip, back up under 05
  let len = 0;
  const layout = () => {
    if (!svg.getClientRects().length) return;
    const box = svg.getBoundingClientRect();
    const at = (k) => {
      const r = k.getBoundingClientRect();
      return r.left + r.width / 2 - box.left;
    };
    const x1 = at(keys[7]);
    const x0 = at(keys[4]);
    const y = 4;
    const dip = 52;
    th.setAttribute('d', `M${x1},${y} C${x1},${dip} ${x0},${dip} ${x0},${y}`);
    len = th.getTotalLength();
    label.setAttribute('x', String((x0 + x1) / 2));
    label.setAttribute('y', String(dip + 16));
    label.textContent = 'WEAK SPOTS RE-WEIGHT THE NEXT RUN';
  };
  new ResizeObserver(layout).observe(flow);
  document.fonts?.ready.then(layout);
  layout();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = (t) => {
    if (len) {
      const u = still ? 0.5 : ((t / 2600) % 1);
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; // ease in-out along the thread
      const p = th.getPointAtLength(e * len);
      pulse.setAttribute('cx', String(p.x));
      pulse.setAttribute('cy', String(p.y));
      pulse.setAttribute('opacity', String(still ? 1 : Math.sin(Math.PI * u) ** 0.6));
    }
    if (!still) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
