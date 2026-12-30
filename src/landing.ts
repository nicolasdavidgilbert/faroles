import { box, fit, house, lantern, mix, moodOf, scene, WORLDS } from './art.ts';
import { parse, status } from './engine.ts';

export const DEMO = ['.#..', '....', '..#.', '#...']; // sin simetría de giro: las calles libres no deben formar símbolos
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function view(canvas: HTMLCanvasElement, rows: string[], lamps: number[], z: number) {
  const p = parse(rows), s = new Int8Array(p.cells.length), glow = new Float32Array(s.length), delay = new Float32Array(s.length);
  lamps.forEach(i => { s[i] = 1; });
  let st = status(p, s), last = 0, cursor = -1, seed = 3, raf = 0;
  st.lit.forEach(i => { glow[i] = 1; });
  const g = fit(canvas, z * p.w, z * p.h);
  function paint(now: number) {
    raf = 0; const dt = last ? Math.min(50, now - last) : 16; last = now; let moving = false;
    g.clearRect(0, 0, z * p.w, z * p.h);
    const at = (i: number) => [i % p.w * z, Math.floor(i / p.w) * z];
    for (const i of p.streets) {
      const goal = st.lit.has(i) ? 1 : 0;
      if (delay[i] > 0) { delay[i] -= dt; moving = true; }
      else if (glow[i] !== goal) { const d = goal - glow[i]; glow[i] = still || Math.abs(d) < .02 ? goal : glow[i] + d * Math.min(1, dt / 70); moving = true; }
      const [x, y] = at(i); g.fillStyle = mix('#223357', '#f2b04a', glow[i]);
      box(g, x + z * .035, y + z * .035, z * .93, z * .93, z * .12); g.fill();
    }
    g.lineCap = 'round';
    for (const i of p.streets) if (s[i] === 1) for (const full of p.rays[i]) {
      const hit = full.findIndex((j, k) => k > 0 && s[j] === 1), ray = hit > 0 ? full.slice(0, hit + 1) : full;
      if (ray.length < 2) continue;
      g.strokeStyle = hit > 0 ? '#c9301c' : '#fff3c466'; g.lineWidth = z * (hit > 0 ? .1 : .16); g.beginPath();
      ray.forEach((j, k) => { const [x, y] = at(j); g[k ? 'lineTo' : 'moveTo'](x + z / 2, y + z / 2); }); g.stroke();
    }
    p.cells.forEach((c, i) => {
      const [x, y] = at(i), k = p.clues.findIndex(q => q.cell === i);
      if (s[i] === 1) lantern(g, x, y, z, 1, st.conflicts.has(i));
      else if (c !== '.') {
        const near = [i % p.w ? i - 1 : -1, i % p.w < p.w - 1 ? i + 1 : -1, i - p.w, i + p.w].some(j => st.lit.has(j)), mood = st.won ? 'happy' : moodOf(k < 0 ? '' : st.clues[k], near);
        house(g, x, y, z, i * 7 + seed, st.won ? 1 : mood === 'happy' ? .55 : .1, k < 0 ? '' : c, k < 0 ? '' : st.clues[k], WORLDS[0], mood);
      }
      if (i === cursor) { g.strokeStyle = '#fff'; g.lineWidth = z * .05; box(g, x + z * .06, y + z * .06, z * .88, z * .88, z * .12); g.stroke(); }
    });
    if (moving) draw(); else last = 0;
  }
  const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
  draw();
  return { p, draw, get state() { return st; }, move(d: number[]) {
    const c = Math.max(0, cursor), x = Math.min(p.w - 1, Math.max(0, c % p.w + d[0])), y = Math.min(p.h - 1, Math.max(0, Math.floor(c / p.w) + d[1]));
    cursor = cursor < 0 ? 0 : y * p.w + x; draw(); return cursor;
  }, get cursor() { return cursor; }, tap(i: number, pointer = false) {
    if (pointer) cursor = -1;
    if (p.cells[i] === '.') { s[i] = s[i] ? 0 : 1; if (s[i]) p.see[i].forEach((d, j) => { if (!st.lit.has(j)) delay[j] = still ? 0 : d * 45; }); st = status(p, s); }
    draw(); return st;
  } };
}

const demo = document.getElementById('demo') as HTMLCanvasElement, say = document.getElementById('say')!;
const cell = Math.floor(Math.min(92, (document.documentElement.clientWidth - 40) / 4));
const v = view(demo, DEMO, [], cell);
function talk() {
  const st = v.state, left = v.p.streets.length - st.lit.size;
  say.textContent = st.won ? '¡Barrio encendido! Hay muchos más esperándote.' : st.conflicts.size ? 'Esos dos se alumbran entre sí. Quita uno.' : left === v.p.streets.length ? 'Pruébalo aquí: toca una calle.' : left === 1 ? 'Queda una calle a oscuras.' : `Quedan ${left} calles a oscuras.`;
}
demo.addEventListener('pointerdown', e => {
  if (e.button) return;
  const r = demo.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / cell), y = Math.floor((e.clientY - r.top) / cell);
  if (x >= 0 && y >= 0 && x < v.p.w && y < v.p.h) { v.tap(y * v.p.w + x, true); talk(); }
});
demo.addEventListener('keydown', e => {
  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
  if (d) { e.preventDefault(); v.move(d); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (v.cursor >= 0) { v.tap(v.cursor); talk(); } }
});
document.querySelectorAll<HTMLCanvasElement>('canvas[data-rows]').forEach(c => { view(c, c.dataset.rows!.split('/'), c.dataset.lamps!.split(',').map(Number), 52); });

try { // quien ya juega aquí vuelve directo a lo suyo
  if (JSON.parse(localStorage.getItem('faroles') || '{}').done?.length) document.getElementById('play')!.textContent = 'Seguir jugando';
} catch { /* sin partida */ }

function skyline() {
  const c = document.getElementById('town') as HTMLCanvasElement, w = document.documentElement.clientWidth, g = fit(c, w, 150), z = 72, n = Math.ceil(w / z) + 1;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) house(g, i * z - (row ? 0 : z / 2), row ? 150 - z * .92 : 150 - z * 1.6, z, i * 5 + row * 3 + 1, (i * 7 + row * 3) % 5 ? 1 : .1, '', '', WORLDS[(i + row * 4) % WORLDS.length]);
}
const list = document.getElementById('worlds')!;
list.replaceChildren(...WORLDS.map(t => {
  const li = document.createElement('li'), c = document.createElement('canvas'), h = document.createElement('h3'), q = document.createElement('p');
  c.setAttribute('aria-hidden', 'true'); h.textContent = t.name; h.style.color = t.accent; q.textContent = t.sub; li.style.background = t.page; li.append(c, h, q);
  const g = fit(c, 390, 220); c.style.cssText = ''; scene(g, t, 390, 220, 4, 4); scene.front(g, t, 390, 220, 0); return li;
}));
skyline(); addEventListener('resize', skyline);
