import { adPrivacy, watchAd } from './ads.ts';
import { armNotices, noticesAllowed, pickNews, PUSH, setPush, TIENDA } from './avisos.ts';
import type { NoticePrefs } from './avisos.ts';
import { daily, endless, FIXED, hint, parse, status } from './engine.ts';
import type { Puzzle } from './engine.ts';
import { fit, box, house, lantern, mix, scene, skin, worldAt, worldName, WORLDS } from './art.ts';
import type { World } from './art.ts';
import { LEVELS } from './levels.ts';
import { MIRROR, TUTORIAL } from './tutorial.ts';
import type { Lesson } from './tutorial.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const screen = (id: string) => { for (const x of ['home', 'map', 'settings', 'game']) $(x).hidden = x !== id; };
let world: World = WORLDS[0];
function wear(t: World) { // viste la interfaz con los colores del barrio
  world = t; const e = document.documentElement.style;
  for (const [k, v] of Object.entries(skin(t))) e.setProperty('--' + k, v);
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', t.page);
}
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = (k: string) => Math.round(Date.parse(k + 'T00:00:00Z') / 864e5);

// --- App Android (Capacitor): puente nativo sin librerías en la web ---
type Bridge = { isNativePlatform(): boolean; nativePromise(plugin: string, method: string, o?: object): Promise<any>; addListener(plugin: string, event: string, cb: (e: any) => void): void };
const bridge = (window as unknown as { Capacitor?: Bridge }).Capacitor;
const app = bridge?.isNativePlatform() ? bridge : null;

// --- Guardado local ---
type Run = { id: string; conflicts: number; resets: number; level: string; start: string; seconds: number; taps: number; undos: number; hints: number; won: boolean };
type Save = { done: number[]; daily: string; streak: number; mute: boolean; tut: boolean; mir: boolean; player: string; tester: string; pending: string[]; runs: Run[]; tips: number; adPrivacy: boolean; resent: boolean; avisos: NoticePrefs; seen: string[] };
const save: Save = { done: [], daily: '', streak: 0, mute: false, tut: false, mir: false, player: '', tester: '', pending: [], runs: [], tips: 3, adPrivacy: false, resent: false, avisos: { reto: false, hora: 19, barrio: false, push: false }, seen: [] };
try { Object.assign(save, JSON.parse(localStorage.getItem('faroles') || '{}')); } catch { /* sin guardado previo */ }
if (save.done.length) save.tut = true; // quien ya jugaba no repite el tutorial
if (save.done.some(i => i >= 12)) save.mir = true;
// Hasta la 0.5.0 el servidor podía rechazar tandas enteras: se reenvía una vez todo lo guardado. Repetir no duplica.
if (!save.resent) { save.pending = save.runs.map(r => r.id); save.resent = true; }
const store = () => { try { localStorage.setItem('faroles', JSON.stringify(save)); } catch { /* modo privado */ } };

// --- Envío de datos: lo local es solo una cola por si no hay conexión ---
const VERSION = '__VERSION__' + (app ? 'a' : ''); // la «a» distingue la app de la web
const API = (app ? 'https://faroles.nicogilbert.es' : '') + '/api/runs';
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; // randomUUID no existe en http
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
if (!save.player) save.player = uuid();
function setTester(url: string) { // enlace por persona: ?de=Ana
  let who: string | undefined;
  try { who = new URL(url).searchParams.get('de')?.trim(); } catch { /* enlace raro */ }
  if (who && /^[\p{L}\p{N} _-]{1,24}$/u.test(who)) save.tester = who;
  store();
  $('who').textContent = save.tester ? `, y con el nombre «${save.tester}» de tu enlace` : '';
}
setTester(location.href);
if (app) {
  void app.nativePromise('App', 'getLaunchUrl').then(r => { if (r?.url) setTester(r.url); }).catch(() => {});
  app.addListener('App', 'appUrlOpen', e => setTester(e.url));
  app.addListener('App', 'backButton', () => {
    const d = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (d) d.close(); else if (!$('game').hidden) $('back').click(); else if (!$('settings').hidden || !$('map').hidden) home(area); else void app.nativePromise('App', 'minimizeApp');
  });
}
let sending = false, retry = 0 as unknown as ReturnType<typeof setTimeout>;
function mark() { if (!save.pending.includes(run.id)) save.pending.push(run.id); store(); void flush(); }
async function flush() {
  if (sending || !location.protocol.startsWith('http')) return;
  const batch = save.runs.filter(r => save.pending.includes(r.id)).slice(0, 50).map(r => ({ ...r }));
  if (!batch.length) { save.pending = []; return; }
  sending = true; let settled = false;
  try {
    const r = await fetch(API, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player: save.player, tester: save.tester || null, version: VERSION, runs: batch }) });
    settled = r.ok || r.status === 400; // un 400 nunca se arreglará reintentando
  } catch { /* sin conexión: queda en cola */ }
  sending = false;
  if (!settled) { clearTimeout(retry); retry = setTimeout(() => void flush(), 15_000); return; }
  const same = new Set(batch.filter(b => JSON.stringify(b) === JSON.stringify(save.runs.find(r => r.id === b.id))).map(b => b.id));
  save.pending = save.pending.filter(id => !same.has(id)); store();
  if (save.pending.length) void flush();
}
addEventListener('online', () => void flush());

// --- Sonido ---
let audio: AudioContext | null = null;
function note(freq: number, at = 0, len = 0.35, vol = 0.12, type: OscillatorType = 'triangle') {
  if (save.mute) return;
  try {
    audio ||= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.02);
  } catch { /* sin audio */ }
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const tone = (n: number) => 262 * 2 ** (SCALE[Math.min(n, SCALE.length - 1)] / 12);
const buzz = (ms: number) => { if (!save.mute && navigator.vibrate) navigator.vibrate(ms); };

// --- Niveles infinitos: se preparan en segundo plano mientras juegas ---
const ready = new Map<number, Promise<string[]>>();
let worker: Worker | null = null;
const waiting = new Map<number, (r: string[]) => void>();
try {
  const code = $('engine').textContent + '\nonmessage = e => postMessage([e.data, Engine.endless(e.data)]);';
  worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  worker.onmessage = e => { waiting.get(e.data[0])?.(e.data[1]); waiting.delete(e.data[0]); };
  worker.onerror = () => { worker = null; waiting.forEach((done, n) => done(endless(n))); waiting.clear(); };
} catch { worker = null; }
function getLevel(n: number): Promise<string[]> {
  if (n < FIXED) return Promise.resolve(LEVELS[n]);
  let r = ready.get(n);
  if (!r) {
    r = new Promise(done => {
      if (worker) { waiting.set(n, done); worker.postMessage(n); } else setTimeout(() => done(endless(n)), 30);
    });
    ready.set(n, r);
    if (ready.size > 12) ready.delete(ready.keys().next().value!);
  }
  return r;
}

// --- Partida ---
const COACH: Record<number, string> = {
  0: 'Si dudas, toca una casa: verás qué casillas cuenta.',
  1: 'Un truco: busca primero los 0 y márcalos con ×.',
};
let p: Puzzle, s: Int8Array, level = 0, isDaily = false, todayKey = '';
let past: Int8Array[] = [], run: Run, t0 = 0, spent = 0, won = false, cursor = -1, focus = -1;
let shown: Float32Array, from: Float32Array, goal: Float32Array, begin: Float32Array, popAt: Float32Array, wave = 0;
let size = 50, raf = 0, st: ReturnType<typeof status>;
const board = $<HTMLCanvasElement>('board');
const clock = () => (spent + (document.hidden || won ? 0 : performance.now() - t0)) / 1000;

let ticket = 0;
let queue: Lesson[] = [], lessonAt = 0, step = 0, after = () => {}, inLesson = false;
const rings = new Set<number>();
const nowStep = () => queue[lessonAt].steps[step];
function teach(list: Lesson[], then: () => void) { ticket++; queue = list; after = then; lessonAt = 0; startLesson(); }
function startLesson() {
  const l = queue[lessonAt];
  inLesson = true; isDaily = false; step = 0; p = parse(l.rows); wear(WORLDS[0]);
  $('title').textContent = queue === MIRROR ? 'Algo nuevo' : 'Cómo se juega';
  begin2(MIRROR.includes(queue[lessonAt]) ? 'espejo' : `T${lessonAt + 1}`);
  if (l.lamps) { l.lamps.forEach(i => { s[i] = 1; }); update(-1); }
  showStep();
}
function showStep() { const q = nowStep(); rings.clear(); q.ring?.forEach(i => rings.add(i)); coach(q.say); draw(); }
function advance() {
  if (won) return;
  const need = nowStep().need;
  if (need && Object.entries(need).every(([i, v]) => s[+i] === v) && step < queue[lessonAt].steps.length - 1) { step++; note(523, .08, .25, .08); showStep(); }
}
function endLessons() {
  inLesson = false; if (queue === MIRROR) save.mir = true; else save.tut = true;
  store(); after();
}
async function open(n: number, asDaily = false) {
  const mine = ++ticket, slow = setTimeout(() => { $('lead').textContent = 'Preparando el nivel…'; }, 120);
  const rows = asDaily ? daily(dayKey()) : await getLevel(n);
  clearTimeout(slow);
  if (mine !== ticket) return; // el jugador ya abrió otra cosa
  if (!save.tut) return teach(TUTORIAL, () => open(n, asDaily));
  if (!save.mir && /[\/\\]/.test(rows.join(''))) return teach(MIRROR, () => open(n, asDaily));
  inLesson = false;
  level = n; isDaily = asDaily; todayKey = dayKey();
  p = parse(rows);
  wear(worldAt(asDaily ? dayNum(todayKey) : Math.floor(n / AREA)));
  if (!asDaily) void getLevel(n + 1);
  $('title').textContent = asDaily ? 'Reto de hoy' : `Nivel ${n + 1}`;
  begin2(asDaily ? todayKey : String(n + 1));
}
function begin2(label: string) {
  screen('game');
  run = { id: uuid(), conflicts: 0, resets: 0, level: label, start: new Date().toISOString(), seconds: 0, taps: 0, undos: 0, hints: 0, won: false };
  save.runs.push(run); if (save.runs.length > 300) save.runs.shift();
  spent = 0; t0 = performance.now();
  clear(); mark();
}
function clear() {
  const n = p.cells.length;
  s = new Int8Array(n); past = []; won = false; wave = 0; focus = -1; cursor = -1;
  shown = new Float32Array(n); from = new Float32Array(n); goal = new Float32Array(n); begin = new Float32Array(n); popAt = new Float32Array(n);
  tipButton(); $('tools').hidden = inLesson; $('lessonbar').hidden = !inLesson; $('done').hidden = true; rings.clear();
  coach(isDaily ? 'Un barrio nuevo cada día, igual para todos.' : COACH[level] || (!inLesson && level % AREA === 0 && world.light ? `En este barrio, los faroles ${world.light}.` : ''));
  update(-1); resize();
}
const coach = (t: string) => { $('coach').textContent = t; };

function update(src: number) {
  st = status(p, s);
  const now = performance.now(); let fresh = 0;
  for (const i of p.streets) {
    const g = st.lit.has(i) ? 1 : 0;
    if (g !== goal[i]) {
      if (g) fresh++;
      from[i] = shown[i]; goal[i] = g;
      begin[i] = now + (g && src >= 0 && !calm ? (p.see[src].get(i) || 0) * 45 : 0);
    }
  }
  $('count').textContent = inLesson ? (queue.length > 1 ? `${lessonAt + 1} de ${queue.length}` : '') : `${st.lit.size}/${p.streets.length}`;
  $<HTMLButtonElement>('undo').disabled = !past.length;
  if (st.won && !won) win();
  draw(); return fresh;
}
function setCell(i: number, v: number) {
  past.push(s.slice()); s[i] = v; focus = -1; if (!inLesson) rings.clear();
  if (v === 1) popAt[i] = performance.now();
  const fresh = update(v === 1 ? i : -1);
  if (won) return;
  if (v === 1 && st.conflicts.has(i)) { run.conflicts++; note(150, 0, .22, .12, 'sawtooth'); buzz(35); }
  else if (v === 1) { buzz(10); for (let k = 0; k < Math.min(fresh, 7); k++) note(tone(k), k * .045, .3, .08); }
  else note(v === 2 ? 330 : 220, 0, .1, .06);
  explain();
}
function tap(i: number) {
  if (won || i < 0) return;
  if (p.cells[i] !== '.') return inspect(i);
  run.taps++;
  if (!inLesson) return setCell(i, (s[i] + 1) % 3);
  const q = nowStep();
  if (q.house) return nudge('Toca la casa del número.');
  if (q.need) {
    if (!(i in q.need)) return nudge(q.need[13] ? 'Desde ahí no le llega la luz. Mira hacia abajo.' : 'Prueba en las casillas resaltadas.');
    if (s[i] === q.need[i]) return;
    coach(q.say);
  }
  setCell(i, (s[i] + 1) % (queue[lessonAt].marks ? 3 : 2));
  advance();
}
const nudge = (t: string) => { note(196, 0, .12, .06); coach(t); };
// Tocar una casa enseña qué casillas cuenta su número.
function inspect(i: number) {
  if (p.cells[i] === '/' || p.cells[i] === '\\') return nudge('Un espejo desvía la luz. Aquí no va farol.');
  const c = p.clues.find(q => q.cell === i);
  if (inLesson && nowStep().need) return nudge('Prueba en las casillas resaltadas.');
  if (!c) return nudge('Una casa sin número no pide nada: solo tapa la luz.');
  note(392, 0, .15, .07);
  if (inLesson && nowStep().house) { step++; showStep(); }
  const have = c.adj.filter(j => s[j] === 1).length;
  rings.clear(); rings.add(i); c.adj.forEach(j => rings.add(j));
  if (!inLesson) coach(c.n === 0 ? `Pide 0: ningún farol en las casillas resaltadas${have ? `. Ahora hay ${have}` : ''}.` : `Pide ${c.n} en las casillas resaltadas. Ahora hay ${have}.`);
  draw();
}
// Dice qué regla falla, para que nunca parezca arbitrario.
function explain() {
  const over = p.clues.find((_, k) => st.clues[k] === 'over'), under = p.clues.find((_, k) => st.clues[k] === 'under');
  if (inLesson && nowStep().need) return;
  if (st.conflicts.size) coach('Esos faroles se alumbran entre sí. Quita uno.');
  else if (over) coach(over.n ? `La casa del ${over.n} tiene faroles de más.` : 'Junto a un 0 no puede haber faroles.');
  else if (st.lit.size === p.streets.length && under) coach(`Todo tiene luz, pero a la casa del ${under.n} le faltan faroles.`);
  else coach(inLesson ? nowStep().then ?? nowStep().say : '');
}
function win() {
  won = true; spent += performance.now() - t0; wave = performance.now() + 250;
  run.seconds = Math.round(spent / 1000); run.won = true;
  if (inLesson) { rings.clear(); } else if (isDaily) {
    if (save.daily !== todayKey) {
      const gap = save.daily ? dayNum(todayKey) - dayNum(save.daily) : 99;
      save.streak = gap <= 2 ? save.streak + 1 : 1; // se perdona un día sin jugar
      save.daily = todayKey;
    }
  } else if (!save.done.includes(level)) save.done.push(level);
  mark(); buzz(60); if (isDaily) rearm();
  [0, 2, 3, 5, 7].forEach((k, n) => note(tone(k), .25 + n * .09, .7, .11));
  coach('');
  setTimeout(() => {
    if (!won) return;
    $('tools').hidden = $('lessonbar').hidden = true; $('done').hidden = false;
    $('doneTitle').parentElement!.className = inLesson ? 'lesson' : '';
    if (inLesson) {
      $('doneTitle').textContent = '¡Bien!'; $('doneInfo').textContent = queue[lessonAt].good; $('share').hidden = $('remind').hidden = true;
      $('next').textContent = lessonAt < queue.length - 1 ? 'Siguiente' : '¡A jugar!'; resize(); return;
    }
    $('doneTitle').textContent = '¡Barrio encendido!';
    $('doneInfo').textContent = `${run.seconds} s${isDaily ? ` · racha ${save.streak}` : ''}`;
    $('share').hidden = !isDaily; $('remind').hidden = !(app && isDaily && !save.avisos.reto);
    if (!isDaily && areaDone()) $('doneTitle').textContent = `¡${worldName(Math.floor(level / AREA))}, completo!`;
    $('next').textContent = isDaily ? 'Ver mi barrio' : areaDone() ? 'Ver el mapa' : lastOfArea() ? 'Ver mi barrio' : 'Siguiente'; resize();
  }, calm ? 100 : 750);
}

function resize() {
  if ($('game').hidden || !p) return;
  const r = board.parentElement!.getBoundingClientRect();
  size = Math.floor(Math.min(r.width / p.w, r.height / p.h, 92));
  const spare = Math.min(170, Math.floor(r.height - size * p.h - 10)); // el paisaje solo ocupa el alto que sobra
  $('view').hidden = spare < 80; viewLit = -1;
  if (spare >= 80) fit($<HTMLCanvasElement>('view'), Math.min(r.width, Math.max(size * p.w, 300)), spare);
  fit(board, size * p.w, size * p.h); draw();
}
let viewLit = -1;
function drawView(lit: number) {
  const c = $<HTMLCanvasElement>('view'); if (c.hidden || lit === viewLit) return;
  viewLit = lit; const g = c.getContext('2d')!, r = c.width / 390; g.setTransform(r, 0, 0, r, 0, 0);
  scene(g, world, 390, c.height / r, 5, lit); scene.front(g, world, 390, c.height / r, 0);
}
const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
function paint(now: number) {
  raf = 0; if ($('game').hidden) return;
  const g = board.getContext('2d')!, z = size; let moving = false;
  g.clearRect(0, 0, z * p.w, z * p.h);
  const lights = !won ? 0 : calm ? 5 : Math.min(5, Math.max(0, Math.floor((now - wave) / 130))); drawView(lights); if (won && lights < 5) moving = true;
  p.cells.forEach((c, i) => {
    const x = i % p.w * z, y = Math.floor(i / p.w) * z, pad = z * .035;
    if (c === '.') {
      const t = Math.min(1, Math.max(0, (now - begin[i]) / (calm ? 1 : 190)));
      shown[i] = from[i] + (goal[i] - from[i]) * (1 - (1 - t) ** 3); if (t < 1) moving = true;
      g.fillStyle = mix(world.tile, world.lit, shown[i]);
      box(g, x + pad, y + pad, z - 2 * pad, z - 2 * pad, z * .12); g.fill();
    } else if (c === '/' || c === '\\') {
      g.fillStyle = mix(world.page, world.tile, .45); box(g, x + pad, y + pad, z - 2 * pad, z - 2 * pad, z * .12); g.fill();
      const a = z * .2, b = z * .8, up = c === '/';
      for (const [col, w] of [['#5a7fa8', .17], ['#d8f3ff', .09]] as [string, number][]) {
        g.strokeStyle = col; g.lineWidth = z * w; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x + a, y + (up ? b : a)); g.lineTo(x + b, y + (up ? a : b)); g.stroke();
      }
    }
  });
  // haces de luz: explican hasta dónde llega cada farol
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const i of p.streets) if (s[i] === 1) {
    const reach = calm ? 99 : (now - popAt[i]) / 45;
    for (const full of p.rays[i]) {
      const hit = full.findIndex((j, k) => k > 0 && s[j] === 1), ray = hit > 0 ? full.slice(0, hit + 1) : full;
      const part = ray.slice(0, Math.max(1, Math.ceil(reach) + 1)); if (part.length < ray.length) moving = true;
      if (part.length < 2) continue;
      g.beginPath(); part.forEach((j, k) => g[k ? 'lineTo' : 'moveTo']((j % p.w + .5) * z, (Math.floor(j / p.w) + .5) * z));
      g.strokeStyle = hit > 0 ? '#fff' : world.beam + '70'; g.lineWidth = z * .16; g.stroke();
      if (hit > 0) { g.strokeStyle = '#c9301c'; g.lineWidth = z * .1; g.stroke(); }
    }
  }
  p.cells.forEach((c, i) => {
    const x = i % p.w * z, y = Math.floor(i / p.w) * z;
    if (s[i] === 1) {
      const t = calm ? 1 : Math.min(1, (now - popAt[i]) / 220); if (t < 1) moving = true;
      const u = t - 1; lantern(g, x, y, z, 1 + 2.7 * u * u * u + 1.7 * u * u, st.conflicts.has(i), world);
    } else if (s[i] === 2) {
      g.strokeStyle = shown[i] > .5 ? mix(world.lit, '#000000', .62) : mix(world.tile, '#ffffff', .62); g.lineWidth = z * .06; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + z * .4, y + z * .4); g.lineTo(x + z * .6, y + z * .6); g.moveTo(x + z * .6, y + z * .4); g.lineTo(x + z * .4, y + z * .6); g.stroke();
    } else if (c === '#' || (c >= '0' && c <= '4')) {
      const k = p.clues.findIndex(q => q.cell === i), state = k < 0 ? '' : st.clues[k];
      let glow = state === 'ok' ? .55 : 0, lift = 0;
      if (won) {
        const t = calm ? 1 : (now - wave - (x + y) / z * 55) / 320; if (t < 1) moving = true;
        const v = Math.min(1, Math.max(0, t)); glow = Math.max(glow, v); lift = Math.sin(v * Math.PI) * z * .14;
      }
      house(g, x, y - lift, z, i * 7 + level, glow, k < 0 ? '' : c, state, world);
    }
    if (i === focus || i === cursor || rings.has(i)) { box(g, x + z * .06, y + z * .06, z * .88, z * .88, z * .12); g.strokeStyle = '#0c1222aa'; g.lineWidth = z * .1; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = z * .06; g.stroke(); }
  });
  if (moving) draw();
}

board.addEventListener('pointerdown', e => {
  if (e.button) return;
  const r = board.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / size), y = Math.floor((e.clientY - r.top) / size);
  cursor = -1; if (x >= 0 && y >= 0 && x < p.w && y < p.h) tap(y * p.w + x);
});
board.addEventListener('keydown', e => {
  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
  if (d) {
    e.preventDefault(); const c = Math.max(0, cursor);
    const x = Math.min(p.w - 1, Math.max(0, c % p.w + d[0])), y = Math.min(p.h - 1, Math.max(0, Math.floor(c / p.w) + d[1]));
    cursor = cursor < 0 ? 0 : y * p.w + x; draw();
  } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tap(cursor); }
});
$('undo').onclick = () => { const q = past.pop(); if (!q || won) return; run.undos++; s = q; focus = -1; rings.clear(); coach(''); note(247, 0, .1, .06); update(-1); };
$('reset').onclick = () => { if (!won) { run.resets++; clear(); } };
// Tres pistas por dispositivo; después, en la app, cada vídeo da otra.
let adBusy = false;
function tipButton() {
  const b = $('hint') as HTMLButtonElement; b.disabled = adBusy;
  b.textContent = adBusy ? 'Cargando…' : save.tips > 0 ? `Pista (${save.tips})` : app ? 'Ver vídeo:\n+1 pista' : 'Sin pistas';
  const more = document.getElementById('more'); if (more) more.hidden = save.tips > 0 || inLesson; // solo existe en la web
}
async function refill() {
  if (adBusy) return;
  if (!app) { coach('Has gastado tus 3 pistas. En la app para Android puedes conseguir más.'); return; }
  const at = run.id, here = () => run.id === at && !won && !$('game').hidden, seconds = clock();
  adBusy = true; tipButton();
  const r = await watchAd(app, { muted: save.mute, wanted: here, onReward: () => { save.tips++; store(); }, onPrivacy: () => { save.adPrivacy = true; store(); } });
  adBusy = false; tipButton();
  if (!here()) return;
  if (r !== 'none') { spent = seconds * 1000; t0 = performance.now(); } // el vídeo no cuenta como tiempo de juego
  coach(r === 'reward' ? 'Has ganado una pista. Úsala cuando quieras.' : r === 'closed' ? 'Para ganar la pista hay que ver el vídeo entero.' : 'Ahora no hay ningún vídeo disponible. Comprueba la conexión o prueba más tarde.');
}
$('privacy').onclick = () => {
  if (app) adPrivacy(app).catch(() => { $('privacy').textContent = 'No se pudo abrir. Comprueba la conexión.'; });
};
$('hint').onclick = () => {
  if (won) return; if (save.tips < 1) { void refill(); return; }
  const h = hint(p, s); if (!h) return;
  run.hints++; save.tips--; store(); tipButton();
  if (h.kind === 'wrong') { setCell(h.cell, 0); coach('Esa casilla estaba mal. La he vaciado.'); }
  else {
    setCell(h.cell, 1);
    if (!won) coach(h.kind === 'clue' ? 'Una casa necesitaba este farol para llegar a su número.' : h.kind === 'only' ? 'Había una calle que solo se podía iluminar desde aquí.' : 'Aquí va un farol: las otras opciones se contradicen.');
  }
  if (!won) { focus = h.cell; draw(); }
};
const areaDone = () => lastOfArea() && firstPending() > level;
const lastOfArea = () => level % AREA === AREA - 1;
const leave = () => { if (!won) run.seconds = Math.round(clock()); mark(); };
$('back').onclick = () => { leave(); home(); };
$('skip').onclick = () => { leave(); endLessons(); };
$('how').onclick = () => teach([...TUTORIAL, ...MIRROR], () => { save.mir = true; store(); home(); });
$('next').onclick = () => { if (inLesson) { if (lessonAt < queue.length - 1) { lessonAt++; startLesson(); } else endLessons(); } else if (isDaily) home(); else if (areaDone()) map(); else if (lastOfArea()) home(Math.floor(level / AREA)); else open(level + 1); };
$('share').onclick = async () => {
  const rows = p.rows.map((r, y) => [...r].map((c, x) => c === '.' ? '🟨' : c === '/' || c === '\\' ? '🪞' : (x + y) % 2 ? '🏠' : '🏡').join('')).join('\n');
  const text = `Faroles ${todayKey}\n🏮 ${run.seconds} s · pistas: ${run.hints} · racha: ${save.streak}\n${rows}`;
  try { if (app) await app.nativePromise('Share', 'share', { text }); else if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); $('share').textContent = 'Copiado'; setTimeout(() => { $('share').textContent = 'Compartir'; }, 1500); } } catch { /* cancelado */ }
};
document.addEventListener('visibilitychange', () => {
  if ($('game').hidden || won) return;
  if (document.hidden) { spent += performance.now() - t0; run.seconds = Math.round(spent / 1000); mark(); } else t0 = performance.now();
});
addEventListener('resize', () => { resize(); if (!$('settings').hidden) lane(); if (!$('map').hidden) map(); });
new ResizeObserver(() => { if (!$('home').hidden) town(); }).observe($('sky'));

// --- Barrio ---
const AREA = 20;
let area = 0;
let townRaf = 0;
function town() { // 20 casas, una por nivel; cada cuatro encendidas aparece una luz en la calle
  cancelAnimationFrame(townRaf);
  const c = $<HTMLCanvasElement>('town'), w = c.parentElement!.clientWidth, h = c.parentElement!.clientHeight; if (!w || !h) return;
  const g = fit(c, w, h), k = w / 390, H = h / k, z = 39, t = world, lit = save.done.filter(i => Math.floor(i / AREA) === area).length;
  g.scale(k, k); scene(g, t, 390, H, 0, 0);
  for (let i = 0; i < AREA; i++) { // la fila del fondo va primero
    const j = (i + 10) % AREA, back = j >= 10;
    house(g, j % 10 * z + (back ? -z * .1 : 0), H - 14 - z * (back ? 1.66 : .94), z * (back ? 1.1 : 1), j * 5 + 1, save.done.includes(area * AREA + j) ? 1 : 0, '', '', t);
  }
  for (let i = 0; i < Math.floor(lit / 4); i++) { const x = (i * 2 + 1) * z; scene.glow(g, x, H - 18, 34, t.glow); lantern(g, x - 14, H - 32, 28, 1, false, t); }
  if (!t.front) return;
  if (calm) { scene.front(g, t, 390, H, 0); return; }
  const base = document.createElement('canvas'); base.width = c.width; base.height = c.height; base.getContext('2d')!.drawImage(c, 0, 0);
  let was = 0;
  const step = (now: number) => {
    if ($('home').hidden) return;
    townRaf = requestAnimationFrame(step); if (now - was < 30) return; was = now; // unos 30 por segundo bastan
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0); g.restore(); scene.front(g, t, 390, H, now / 1000);
  };
  townRaf = requestAnimationFrame(step);
}
// --- Mapa ---
const thumbs = new Map<string, HTMLCanvasElement>();
function thumb(t: World, open: boolean) {
  const key = t.id + open; let c = thumbs.get(key);
  if (!c) {
    c = document.createElement('canvas'); const g = fit(c, 124, 124), k = 124 / 230; g.scale(k, k);
    scene(g, t, 230, 230, 2, 2); scene.front(g, t, 230, 230, 0);
    if (!open) { g.fillStyle = '#0a0e1ea0'; g.fillRect(0, 0, 230, 230); } thumbs.set(key, c);
  }
  const copy = document.createElement('canvas'), g = fit(copy, 124, 124); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); return copy;
}
function map() {
  ticket++; screen('map');
  const last = Math.floor(firstPending() / AREA), n = Math.ceil((last + 2) / WORLDS.length) * WORLDS.length, done = new Set(save.done), w = $('map').clientWidth, x0 = 84, x1 = w - 84;
  area = last; wear(worldAt(last));
  $('stops').replaceChildren(...Array.from({ length: n }, (_, a) => {
    const t = worldAt(a), up = worldAt(a + 1), li = document.createElement('li'), b = document.createElement('button'), open = a <= last;
    const lit = Array.from({ length: AREA }, (_, k) => done.has(a * AREA + k)).filter(Boolean).length;
    li.style.background = `linear-gradient(to top, ${t.page}, ${a < n - 1 ? up.page : t.page})`; li.style.setProperty('--ring', open ? t.accent : '#66718f');
    if (a === last) { li.className = 'here'; b.setAttribute('aria-current', 'step'); }
    const say = !open ? `Niveles ${a * AREA + 1} a ${a * AREA + AREA}` : a === last ? `Estás aquí: ${lit} de ${AREA}` : `${lit} de ${AREA} encendidas`;
    b.innerHTML = `<span><b>${worldName(a)}</b><span>${say}</span></span>`; b.prepend(thumb(t, open)); b.disabled = !open; b.onclick = () => home(a);
    if (a < n - 1) { // camino de luces hasta el siguiente barrio
      const [p0, p1] = a % 2 ? [x1, x0] : [x0, x1];
      li.innerHTML = `<svg width="${w}" height="164" aria-hidden="true"><path pathLength="100" d="M${p0} 164C${p0} 74 ${p1} 90 ${p1} 0" fill="none" stroke="${a < last ? '#ffe9a8' : '#7c86a6'}" stroke-width="${a < last ? 10 : 8}" stroke-linecap="round" stroke-dasharray="0 6.5"/></svg>`;
    }
    li.append(b); return li;
  }));
  document.querySelector('#stops .here')!.scrollIntoView({ block: 'center' });
}
function firstPending() { const s = new Set(save.done); let i = 0; while (s.has(i)) i++; return i; }
function home(show?: number) {
  ticket++;
  screen('home'); $('hello').hidden = true;
  const n = save.done.length, next = firstPending(), today = save.daily === dayKey();
  const alive = save.daily && dayNum(dayKey()) - dayNum(save.daily) <= 2 ? save.streak : 0;
  const last = Math.floor(next / AREA);
  area = Math.min(last, show ?? last);
  const lit = save.done.filter(i => Math.floor(i / AREA) === area).length;
  $('lead').textContent = lit === AREA ? '¡Todo este barrio está encendido!' : lit ? `${lit} de ${AREA} casas encendidas.` : 'El barrio está a oscuras. Enciéndelo.';
  wear(worldAt(area));
  $('areaName').innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20"/></svg><span>${worldName(area)}</span>`; $('areaName').setAttribute('aria-label', `${worldName(area)}. Abrir el mapa de barrios`);
  $<HTMLButtonElement>('prevArea').disabled = area === 0; $('prevArea').onclick = () => home(area - 1);
  $<HTMLButtonElement>('nextArea').disabled = area === last; $('nextArea').onclick = () => home(area + 1);
  void getLevel(next);
  $('play').textContent = n ? `Seguir en el nivel ${next + 1}` : 'Empezar';
  $('play').onclick = () => open(next);
  $('daily').textContent = (today ? 'Reto de hoy completado' : 'Reto de hoy') + (alive ? ` · racha ${alive}` : '');
  $('daily').onclick = () => open(0, true);
  $('houses').replaceChildren(...Array.from({ length: AREA }, (_, k) => {
    const i = area * AREA + k, b = document.createElement('button'), lit = save.done.includes(i);
    b.textContent = String(i + 1); b.className = lit ? 'lit' : i === next ? 'now' : '';
    b.disabled = i > next + 2 && !lit; // se pueden saltar dos niveles
    b.setAttribute('aria-label', `Nivel ${i + 1}${lit ? ', completado' : ''}`); b.onclick = () => open(i); return b;
  }));
  town();
}

// --- Ajustes ---
function lane() { // una calle del barrio actual: se enciende con el sonido
  const c = $<HTMLCanvasElement>('lane'), w = c.parentElement!.clientWidth - 36, g = fit(c, w, 112), k = w / 390;
  g.scale(k, k); scene(g, world, 390, 112 / k, 5, save.mute ? 0 : 5);
}
function settings() {
  ticket++; screen('settings');
  $('mute').setAttribute('aria-checked', String(!save.mute)); $('muteInfo').textContent = save.mute ? 'Apagado, también la vibración.' : 'Encendido, con vibración.';
  const a = save.avisos, on = [a.reto && `reto a las ${a.hora}:00`, a.barrio && 'volver al barrio', a.push && 'novedades'].filter(Boolean).join(', ');
  $('alertsInfo').textContent = on ? on[0].toUpperCase() + on.slice(1) + '.' : 'Apagados.';
  $('version').textContent = 'Faroles __VERSION__'; lane();
}
$('gear').onclick = settings;
$('areaName').onclick = map; $('unmap').onclick = () => home(area);
$('leave').onclick = () => home(area);
$('mute').onclick = () => { save.mute = !save.mute; store(); settings(); note(523); };
$('priv').onclick = $('note').onclick = $('hello').onclick = () => {
  $('appPrivacy').hidden = !app; $('privacy').hidden = !save.adPrivacy; $('privacy').textContent = 'Privacidad de los anuncios';
  const d = $<HTMLDialogElement>('privacidad'); d.showModal(); d.scrollTop = 0;
};
$('data').onclick = () => {
  $('dataNote').textContent = save.pending.length ? 'Hay partidas pendientes de enviar. Se enviarán cuando haya conexión.' : 'Todo enviado.';
  const head = 'nivel | seg | toques | deshacer | pistas | ganado';
  $('stats').textContent = [head, ...save.runs.map(r => [r.level, r.seconds, r.taps, r.undos, r.hints, r.won ? 'sí' : 'no'].join(' | '))].join('\n');
  $<HTMLDialogElement>('dlg').showModal();
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('stats').textContent!); $('copy').textContent = 'Copiado'; } catch { $('copy').textContent = 'Selecciona el texto y cópialo'; } };

// --- Avisos ---
const doneToday = () => save.daily === dayKey();
const rearm = () => { if (app) void armNotices(app, save.avisos, doneToday); };
let pushDone = (_ok: boolean) => {};
function registerPush(): Promise<boolean> { // activada de verdad solo cuando Google entrega el código
  return new Promise(done => {
    const t = setTimeout(() => pushDone(false), 20_000);
    pushDone = ok => { clearTimeout(t); pushDone = () => {}; done(ok); };
    void setPush(app!, true).then(ok => { if (!ok) pushDone(false); });
  });
}
async function setNotice(change: Partial<NoticePrefs>): Promise<boolean> {
  if (!app) return false;
  const on = Object.values(change).includes(true);
  if (on && !await noticesAllowed(app, true)) { showNotices('Android tiene bloqueados los avisos de Faroles. Puedes permitirlos en Ajustes → Aplicaciones → Faroles → Notificaciones.'); return false; }
  if (change.push !== undefined) {
    if (change.push) { $('aNote').textContent = 'Conectando…'; $<HTMLInputElement>('aPush').disabled = true; }
    const ok = change.push && await registerPush(); $<HTMLInputElement>('aPush').disabled = false;
    if (change.push && !ok) { void setPush(app, false); showNotices('No se pudo activar «Novedades». Comprueba la conexión y vuelve a intentarlo.'); return false; }
    if (!change.push) await setPush(app, false);
  }
  Object.assign(save.avisos, change); store(); rearm(); showNotices(); return true;
}
function showNotices(note = '') {
  const a = save.avisos;
  $<HTMLInputElement>('aReto').checked = a.reto; $<HTMLInputElement>('aBarrio').checked = a.barrio; $<HTMLInputElement>('aPush').checked = a.push;
  $<HTMLSelectElement>('aHora').value = String(a.hora); $<HTMLSelectElement>('aHora').disabled = !a.reto;
  $('aPushRow').hidden = !PUSH; $('aNote').textContent = note;
}
$('alerts').hidden = !app;
$('alerts').onclick = () => { showNotices(); $<HTMLDialogElement>('avisos').showModal(); };
$('avisos').addEventListener('close', () => { if (!$('settings').hidden) settings(); });
$('aReto').onchange = () => void setNotice({ reto: $<HTMLInputElement>('aReto').checked });
$('aBarrio').onchange = () => void setNotice({ barrio: $<HTMLInputElement>('aBarrio').checked });
$('aPush').onchange = () => void setNotice({ push: $<HTMLInputElement>('aPush').checked });
$('aHora').onchange = () => { save.avisos.hora = Number($<HTMLSelectElement>('aHora').value); store(); rearm(); };
$('remind').onclick = async () => { const ok = await setNotice({ reto: true }); $('remind').hidden = true; coach(ok ? `Te avisaré sobre las ${save.avisos.hora}:00. Puedes cambiarlo en Ajustes.` : 'Los avisos están bloqueados en los ajustes de Android.'); resize(); };

function showNews(n: { id: string; text: string; button: string; link: string }) {
  $('newsText').textContent = n.text; $('news').hidden = false;
  const a = $<HTMLAnchorElement>('newsGo'); a.hidden = !n.link; a.textContent = n.button; if (n.link) a.href = n.link;
  $('newsNo').textContent = n.link ? 'Ahora no' : 'Entendido';
  $('newsNo').onclick = () => { $('news').hidden = true; save.seen = [...save.seen.filter(x => x !== n.id), n.id].slice(-20); store(); };
}
let newsAt = -Infinity;
async function checkNews() {
  if (performance.now() - newsAt < 36e5 || !location.protocol.startsWith('http')) return;
  newsAt = performance.now();
  try {
    const r = await fetch((app ? 'https://faroles.nicogilbert.es' : '') + '/avisos.json', { cache: 'no-store' });
    if (!r.ok) return;
    const n = pickNews(await r.json(), { version: '__VERSION__', app: !!app, store: TIENDA, seen: save.seen, today: dayKey() });
    if (n) showNews(n);
  } catch { newsAt = -Infinity; /* sin conexión: se mira la próxima vez */ }
}
function follow(go: unknown) { // al tocar una notificación
  if (go !== 'reto' || doneToday() || (inLesson && !$('game').hidden)) return;
  document.querySelector<HTMLDialogElement>('dialog[open]')?.close();
  if (!$('game').hidden) { if (isDaily) return; leave(); }
  void open(0, true);
}
if (app) {
  app.addListener('LocalNotifications', 'localNotificationActionPerformed', e => follow(e?.notification?.extra?.go));
  if (PUSH) {
    app.addListener('PushNotifications', 'registration', () => pushDone(true));
    app.addListener('PushNotifications', 'registrationError', () => pushDone(false));
    app.addListener('PushNotifications', 'pushNotificationActionPerformed', e => follow(e?.notification?.data?.go));
    app.addListener('PushNotifications', 'pushNotificationReceived', e => { // con el juego abierto Android no la muestra
      const text = [e?.title, e?.body].filter(x => typeof x === 'string' && x).join('. ').slice(0, 300);
      if (text) showNews({ id: 'push', text, button: '', link: '' });
    });
    if (save.avisos.push) void noticesAllowed(app).then(ok => { if (ok) void setPush(app, true); });
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rearm(); void checkNews(); } });
home();
if (!save.tut && !save.runs.length) { // primera vez: directo al tutorial y, al acabar, al nivel 1
  $('hello').hidden = false; teach(TUTORIAL, () => { $('hello').hidden = true; void open(0); });
}
void flush(); rearm(); void checkNews();
