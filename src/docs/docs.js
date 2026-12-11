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

// the command and the agent prompt in Run it: a Copy button on each
for (const pre of document.querySelectorAll('pre.cmd')) {
  const b = Object.assign(document.createElement('button'), {type: 'button', className: 'copy', textContent: 'Copy'});
  b.setAttribute('aria-label', 'Copy to the clipboard');
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.querySelector('code').textContent.trim());
      b.textContent = 'Copied';
    } catch {
      b.textContent = 'Select it';
    }
    setTimeout(() => (b.textContent = 'Copy'), 1600);
  });
  pre.append(b);
}

// ------------------------------------------------------------------ pipeline walkthrough
// The strip plays through the eight phases by itself, like the teardown kit's auto tour: the
// active key lifts out, a hairline under it fills while it dwells, gates already passed fill in and
// the next one pulses, and the panel below shows the phase and what its gate checks. While the
// pointer (or keyboard focus) is on it, it stops where it is, line and all; pointing at a key shows
// that phase. Leave and it plays on from there. A tap on a touch screen holds the phase a while,
// since there is no "leave". It only runs while it is on screen.
{
  const flow = document.querySelector('.flow');
  const keys = [...flow.querySelectorAll('.key')];
  const gates = [...flow.querySelectorAll('.rail .gt')]; // gate i sits after key i
  const groups = [...flow.querySelectorAll('.grp')];
  const details = [...flow.querySelectorAll('.detail')];
  const count = flow.querySelector('.stage-count b');
  const DWELL = 7000; // about a phase's description plus its gate, read at an easy pace
  const HOLD = 15000; // after a tap on a touch screen, it waits this long before playing on
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cur = -1;
  let elapsed = 0;
  let hovering = false;
  let focused = false;
  let heldUntil = 0;
  let onScreen = false;

  const show = (i, animate = true) => {
    if (i === cur) return;
    cur = i;
    elapsed = 0;
    keys.forEach((k, j) => {
      k.setAttribute('aria-pressed', String(j === i));
      k.querySelector('.prog').style.setProperty('--p', '0');
    });
    gates.forEach((g, j) => {
      g.classList.toggle('passed', j < i);
      g.classList.toggle('next', j === i);
    });
    groups.forEach((g) => g.classList.toggle('cur', g.contains(keys[i])));
    details.forEach((d, j) => {
      d.hidden = j !== i;
      d.classList.remove('in');
      if (j === i && animate) {
        void d.offsetWidth; // restart the entrance
        d.classList.add('in');
      }
    });
    count.textContent = keys[i].dataset.n;
    flow.classList.toggle('looping', i === keys.length - 1);
  };
  keys.forEach((k, i) => {
    k.addEventListener('pointerup', (e) => {
      show(i);
      if (e.pointerType !== 'mouse') heldUntil = performance.now() + HOLD;
    });
    k.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && show(i));
    k.addEventListener('focus', () => show(i));
    k.addEventListener('keydown', (e) => {
      const j = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: keys.length - 1}[e.key];
      if (j == null) return;
      e.preventDefault();
      keys[(j + keys.length) % keys.length].focus();
    });
  });
  flow.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && (hovering = true));
  flow.addEventListener('pointerleave', () => (hovering = false));
  flow.addEventListener('focusin', (e) => (focused = e.target.matches(':focus-visible'))); // keyboard only; a click's focus doesn't count
  flow.addEventListener('focusout', (e) => (focused = flow.contains(e.relatedTarget)));
  new IntersectionObserver(([e]) => (onScreen = e.isIntersecting), {threshold: 0.35}).observe(flow);

  show(0, false);
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(100, now - last);
    last = now;
    const still = reduced || hovering || focused || now < heldUntil;
    if (onScreen && !still && document.visibilityState === 'visible') {
      elapsed += dt;
      keys[cur].querySelector('.prog').style.setProperty('--p', Math.min(1, elapsed / DWELL).toFixed(4));
      if (elapsed >= DWELL) show((cur + 1) % keys.length);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // the loop thread: from under 08, dipping below the strip, back up under 05
  const svg = flow.querySelector('.thread');
  const th = svg.querySelector('.th');
  const pulse = svg.querySelector('.pulse');
  const label = svg.querySelector('.th-t');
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
    const dip = 52;
    th.setAttribute('d', `M${x1},4 C${x1},${dip} ${x0},${dip} ${x0},4`);
    len = th.getTotalLength();
    label.setAttribute('x', String((x0 + x1) / 2));
    label.setAttribute('y', String(dip + 16));
    label.textContent = 'WEAK SPOTS RE-WEIGHT THE NEXT RUN';
  };
  new ResizeObserver(layout).observe(flow);
  document.fonts?.ready.then(layout);
  layout();
  const glide = (t) => {
    if (len) {
      const u = reduced ? 0.5 : (t / 2600) % 1;
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      const pt = th.getPointAtLength(e * len);
      pulse.setAttribute('cx', String(pt.x));
      pulse.setAttribute('cy', String(pt.y));
      pulse.setAttribute('opacity', String(reduced ? 1 : Math.sin(Math.PI * u) ** 0.6));
    }
    if (!reduced) requestAnimationFrame(glide);
  };
  requestAnimationFrame(glide);
}
