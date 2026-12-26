import { daily, endless, FIXED, hint, parse, status } from './engine.ts';
import type { Puzzle } from './engine.ts';
import { LEVELS } from './levels.ts';
import { MIRROR, TUTORIAL } from './tutorial.ts';
import type { Lesson } from './tutorial.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = (k: string) => Math.round(Date.parse(k + 'T00:00:00Z') / 864e5);

// --- App Android (Capacitor): puente nativo sin librerías en la web ---
type Bridge = { isNativePlatform(): boolean; nativePromise(plugin: string, method: string, o?: object): Promise<any>; addListener(plugin: string, event: string, cb: (e: any) => void): void };
const bridge = (window as unknown as { Capacitor?: Bridge }).Capacitor;
const app = bridge?.isNativePlatform() ? bridge : null;

// --- Guardado local ---
type Run = { id: string; conflicts: number; resets: number; level: string; start: string; seconds: number; taps: number; undos: number; hints: number; won: boolean };
type Save = { done: number[]; daily: string; streak: number; mute: boolean; tut: boolean; mir: boolean; player: string; tester: string; pending: string[]; runs: Run[] };
const save: Save = { done: [], daily: '', streak: 0, mute: false, tut: false, mir: false, player: '', tester: '', pending: [], runs: [] };
try { Object.assign(save, JSON.parse(localStorage.getItem('faroles') || '{}')); } catch { /* sin guardado previo */ }
if (save.done.length) save.tut = true; // quien ya jugaba no repite el tutorial
if (save.done.some(i => i >= 12)) save.mir = true;
const store = () => { try { localStorage.setItem('faroles', JSON.stringify(save)); } catch { /* modo privado */ } };

// --- Envío de datos: lo local es solo una cola por si no hay conexión ---
const VERSION = app ? '0.3a' : '0.3'; // la «a» distingue la app de la web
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
  $('note').textContent = `Versión de prueba: guardamos niveles, tiempos, toques y pistas para mejorar el juego${save.tester ? `, con el nombre «${save.tester}»` : ''}.`;
}
setTester(location.href);
if (app) {
  void app.nativePromise('App', 'getLaunchUrl').then(r => { if (r?.url) setTester(r.url); }).catch(() => {});
  app.addListener('App', 'appUrlOpen', e => setTester(e.url));
  app.addListener('App', 'backButton', () => {
    const d = $<HTMLDialogElement>('dlg');
    if (d.open) d.close(); else if (!$('game').hidden) $('back').click(); else void app.nativePromise('App', 'minimizeApp');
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

// --- Dibujo ---
const WALLS = ['#d9694a', '#3f9c93', '#dda13b', '#c95f7d', '#6f86c9', '#7ba05b'];
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };
const box = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

function house(g: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, glow: number, label = '', state = '') {
  const wall = WALLS[seed % WALLS.length];
  g.fillStyle = mix('#33415f', wall, 0.35 + 0.65 * glow);
  box(g, x + s * .12, y + s * .34, s * .76, s * .58, s * .05); g.fill();
  g.fillStyle = mix('#1b2540', '#7d3427', 0.3 + 0.7 * glow);
  g.beginPath(); g.moveTo(x + s * .04, y + s * .4); g.lineTo(x + s * .24, y + s * .1); g.lineTo(x + s * .76, y + s * .1); g.lineTo(x + s * .96, y + s * .4); g.closePath(); g.fill();
  if (!label) {
    for (const k of [.22, .57]) { g.fillStyle = mix('#141d33', '#ffe08a', glow); box(g, x + s * k, y + s * .52, s * .21, s * .24, s * .03); g.fill(); }
    return;
  }
  g.fillStyle = state === 'over' ? '#b3261e' : state === 'ok' ? '#ffe08a' : '#0f182c';
  box(g, x + s * .29, y + s * .43, s * .42, s * .43, s * .09); g.fill();
  if (state === 'over') { g.strokeStyle = '#fff'; g.lineWidth = s * .035; g.stroke(); }
  g.fillStyle = state === 'ok' ? '#5a3a08' : '#fff';
  g.font = `700 ${s * .37}px "Trebuchet MS",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, x + s * .5, y + s * .665);
}

function lantern(g: CanvasRenderingContext2D, x: number, y: number, s: number, pop: number, bad: boolean) {
  g.save(); g.translate(x + s / 2, y + s / 2); g.scale(pop, pop);
  g.strokeStyle = '#30200c'; g.lineWidth = s * .07; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, s * .12); g.lineTo(0, s * .36); g.moveTo(-s * .13, s * .36); g.lineTo(s * .13, s * .36); g.stroke();
  g.fillStyle = bad ? '#ff6a55' : '#fffbe6';
  g.beginPath(); g.moveTo(-s * .2, -s * .2); g.lineTo(s * .2, -s * .2); g.lineTo(s * .12, s * .14); g.lineTo(-s * .12, s * .14); g.closePath(); g.fill();
  g.lineWidth = s * .05; g.stroke();
  g.fillStyle = '#30200c'; g.beginPath(); g.moveTo(-s * .25, -s * .2); g.lineTo(0, -s * .38); g.lineTo(s * .25, -s * .2); g.closePath(); g.fill();
  if (bad) { g.strokeStyle = '#30200c'; g.lineWidth = s * .05; g.beginPath(); g.moveTo(0, -s * .13); g.lineTo(0, 0); g.moveTo(0, s * .07); g.lineTo(0, s * .072); g.stroke(); }
  g.restore();
}

function fit(c: HTMLCanvasElement, w: number, h: number) {
  const r = Math.min(devicePixelRatio || 1, 3);
  c.width = Math.round(w * r); c.height = Math.round(h * r); c.style.width = w + 'px'; c.style.height = h + 'px';
  const g = c.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0); return g;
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
  inLesson = true; isDaily = false; step = 0; p = parse(l.rows);
  $('title').textContent = queue === MIRROR ? 'Algo nuevo' : 'Cómo se juega';
  begin2(queue === MIRROR ? 'espejo' : `T${lessonAt + 1}`);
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
  if (!asDaily) void getLevel(n + 1);
  $('title').textContent = asDaily ? 'Reto de hoy' : `Nivel ${n + 1}`;
  begin2(asDaily ? todayKey : String(n + 1));
}
function begin2(label: string) {
  $('home').hidden = true; $('game').hidden = false;
  run = { id: uuid(), conflicts: 0, resets: 0, level: label, start: new Date().toISOString(), seconds: 0, taps: 0, undos: 0, hints: 0, won: false };
  save.runs.push(run); if (save.runs.length > 300) save.runs.shift();
  spent = 0; t0 = performance.now();
  clear(); mark();
}
function clear() {
  const n = p.cells.length;
  s = new Int8Array(n); past = []; won = false; wave = 0; focus = -1; cursor = -1;
  shown = new Float32Array(n); from = new Float32Array(n); goal = new Float32Array(n); begin = new Float32Array(n); popAt = new Float32Array(n);
  $('tools').hidden = inLesson; $('lessonbar').hidden = !inLesson; $('done').hidden = true; rings.clear();
  coach(isDaily ? 'Un barrio nuevo cada día, igual para todos.' : COACH[level] || '');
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
  mark(); buzz(60);
  [0, 2, 3, 5, 7].forEach((k, n) => note(tone(k), .25 + n * .09, .7, .11));
  coach('');
  setTimeout(() => {
    if (!won) return;
    $('tools').hidden = $('lessonbar').hidden = true; $('done').hidden = false;
    $('doneTitle').parentElement!.className = inLesson ? 'lesson' : '';
    if (inLesson) {
      $('doneTitle').textContent = '¡Bien!'; $('doneInfo').textContent = queue[lessonAt].good; $('share').hidden = true;
      $('next').textContent = lessonAt < queue.length - 1 ? 'Siguiente' : '¡A jugar!'; resize(); return;
    }
    $('doneTitle').textContent = '¡Barrio encendido!';
    $('doneInfo').textContent = `${run.seconds} s${isDaily ? ` · racha ${save.streak}` : ''}`;
    $('share').hidden = !isDaily;
    $('next').textContent = isDaily || lastOfArea() ? 'Ver mi barrio' : 'Siguiente';
  }, calm ? 100 : 750);
}

function resize() {
  if ($('game').hidden || !p) return;
  const r = board.parentElement!.getBoundingClientRect();
  size = Math.floor(Math.min(r.width / p.w, r.height / p.h, 92));
  fit(board, size * p.w, size * p.h); draw();
}
const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
function paint(now: number) {
  raf = 0; if ($('game').hidden) return;
  const g = board.getContext('2d')!, z = size; let moving = false;
  g.clearRect(0, 0, z * p.w, z * p.h);
  p.cells.forEach((c, i) => {
    const x = i % p.w * z, y = Math.floor(i / p.w) * z, pad = z * .035;
    if (c === '.') {
      const t = Math.min(1, Math.max(0, (now - begin[i]) / (calm ? 1 : 190)));
      shown[i] = from[i] + (goal[i] - from[i]) * (1 - (1 - t) ** 3); if (t < 1) moving = true;
      g.fillStyle = mix('#223357', '#f2b04a', shown[i]);
      box(g, x + pad, y + pad, z - 2 * pad, z - 2 * pad, z * .12); g.fill();
    } else if (c === '/' || c === '\\') {
      g.fillStyle = '#18253f'; box(g, x + pad, y + pad, z - 2 * pad, z - 2 * pad, z * .12); g.fill();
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
      g.strokeStyle = hit > 0 ? '#c9301c' : '#fff3c466'; g.lineWidth = z * (hit > 0 ? .1 : .16);
      const part = ray.slice(0, Math.max(1, Math.ceil(reach) + 1)); if (part.length < ray.length) moving = true;
      if (part.length < 2) continue;
      g.beginPath(); part.forEach((j, k) => g[k ? 'lineTo' : 'moveTo']((j % p.w + .5) * z, (Math.floor(j / p.w) + .5) * z)); g.stroke();
    }
  }
  p.cells.forEach((c, i) => {
    const x = i % p.w * z, y = Math.floor(i / p.w) * z;
    if (s[i] === 1) {
      const t = calm ? 1 : Math.min(1, (now - popAt[i]) / 220); if (t < 1) moving = true;
      const u = t - 1; lantern(g, x, y, z, 1 + 2.7 * u * u * u + 1.7 * u * u, st.conflicts.has(i));
    } else if (s[i] === 2) {
      g.strokeStyle = shown[i] > .5 ? '#6b4310' : '#9fb0d0'; g.lineWidth = z * .06; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + z * .4, y + z * .4); g.lineTo(x + z * .6, y + z * .6); g.moveTo(x + z * .6, y + z * .4); g.lineTo(x + z * .4, y + z * .6); g.stroke();
    } else if (c === '#' || (c >= '0' && c <= '4')) {
      const k = p.clues.findIndex(q => q.cell === i), state = k < 0 ? '' : st.clues[k];
      let glow = state === 'ok' ? .55 : 0, lift = 0;
      if (won) {
        const t = calm ? 1 : (now - wave - (x + y) / z * 55) / 320; if (t < 1) moving = true;
        const v = Math.min(1, Math.max(0, t)); glow = Math.max(glow, v); lift = Math.sin(v * Math.PI) * z * .14;
      }
      house(g, x, y - lift, z, i * 7 + level, glow, k < 0 ? '' : c, state);
    }
    if (i === focus || i === cursor || rings.has(i)) { g.strokeStyle = '#fff'; g.lineWidth = z * .06; box(g, x + z * .06, y + z * .06, z * .88, z * .88, z * .12); g.stroke(); }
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
$('hint').onclick = () => {
  if (won) return; const h = hint(p, s); if (!h) return;
  run.hints++;
  if (h.kind === 'wrong') { setCell(h.cell, 0); coach('Esa casilla estaba mal. La he vaciado.'); }
  else {
    setCell(h.cell, 1);
    if (!won) coach(h.kind === 'clue' ? 'Una casa necesitaba este farol para llegar a su número.' : h.kind === 'only' ? 'Había una calle que solo se podía iluminar desde aquí.' : 'Aquí va un farol: las otras opciones se contradicen.');
  }
  if (!won) { focus = h.cell; draw(); }
};
const lastOfArea = () => level % AREA === AREA - 1;
const leave = () => { if (!won) run.seconds = Math.round(clock()); mark(); };
$('back').onclick = () => { leave(); home(); };
$('skip').onclick = () => { leave(); endLessons(); };
$('how').onclick = () => teach([...TUTORIAL, ...MIRROR], () => { save.mir = true; store(); home(); });
$('next').onclick = () => { if (inLesson) { if (lessonAt < queue.length - 1) { lessonAt++; startLesson(); } else endLessons(); } else if (isDaily) home(); else if (lastOfArea()) home(Math.floor(level / AREA)); else open(level + 1); };
$('share').onclick = async () => {
  const rows = p.rows.map((r, y) => [...r].map((c, x) => c === '.' ? '🟨' : c === '/' || c === '\\' ? '🪞' : (x + y) % 2 ? '🏠' : '🏡').join('')).join('\n');
  const text = `Faroles ${todayKey}\n🏮 ${run.seconds} s · pistas: ${run.hints} · racha: ${save.streak}\n${rows}`;
  try { if (app) await app.nativePromise('Share', 'share', { text }); else if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); $('share').textContent = 'Copiado'; setTimeout(() => { $('share').textContent = 'Compartir'; }, 1500); } } catch { /* cancelado */ }
};
document.addEventListener('visibilitychange', () => {
  if ($('game').hidden || won) return;
  if (document.hidden) { spent += performance.now() - t0; run.seconds = Math.round(spent / 1000); mark(); } else t0 = performance.now();
});
addEventListener('resize', () => { resize(); if (!$('home').hidden) town(); });

// --- Barrio ---
const AREA = 20;
let area = 0;
function town() {
  const c = $<HTMLCanvasElement>('town'), w = c.parentElement!.clientWidth - 36, h = 150, g = fit(c, w, h), n = AREA, z = w / 10;
  g.fillStyle = '#223357'; box(g, 0, h - 10, w, 10, 5); g.fill();
  g.fillStyle = '#dce6ff'; for (let i = 0; i < 24; i++) { g.beginPath(); g.arc((i * 83) % w, (i * 37) % 60, i % 3 ? .8 : 1.4, 0, 7); g.fill(); }
  g.fillStyle = '#f6ecd8'; g.beginPath(); g.arc(w - 30, 26, 13, 0, 7); g.fill();
  for (let i = 0; i < n; i++) { // la fila del fondo va primero
    const k = (i + 10) % n, back = k >= 10, on = save.done.includes(area * AREA + k) ? 1 : 0;
    house(g, k % 10 * z + (back ? -z * .1 : 0), h - 8 - z * (back ? 1.72 : .94), z * (back ? 1.1 : 1), k * 5 + 1 + area, on);
  }
}
function firstPending() { const s = new Set(save.done); let i = 0; while (s.has(i)) i++; return i; }
function home(show?: number) {
  ticket++;
  $('game').hidden = true; $('home').hidden = false;
  const n = save.done.length, next = firstPending(), today = save.daily === dayKey();
  const alive = save.daily && dayNum(dayKey()) - dayNum(save.daily) <= 2 ? save.streak : 0;
  const last = Math.floor(next / AREA);
  area = Math.min(last, show ?? last);
  const lit = save.done.filter(i => Math.floor(i / AREA) === area).length;
  $('lead').textContent = lit === AREA ? '¡Todo este barrio está encendido!' : lit ? `${lit} de ${AREA} casas encendidas.` : 'El barrio está a oscuras. Enciéndelo casa por casa.';
  $('areaName').textContent = `Barrio ${area + 1}`;
  $<HTMLButtonElement>('prevArea').disabled = area === 0; $('prevArea').onclick = () => home(area - 1);
  $<HTMLButtonElement>('nextArea').disabled = area === last; $('nextArea').onclick = () => home(area + 1);
  void getLevel(next);
  $('play').textContent = n ? `Seguir en el nivel ${next + 1}` : 'Empezar';
  $('play').onclick = () => open(next);
  $('daily').textContent = (today ? 'Reto de hoy completado' : 'Reto de hoy') + (alive ? ` · racha ${alive}` : '');
  $('daily').onclick = () => open(0, true);
  $('mute').textContent = save.mute ? '🔇' : '🔊'; $('mute').setAttribute('aria-pressed', String(save.mute));
  $('houses').replaceChildren(...Array.from({ length: AREA }, (_, k) => {
    const i = area * AREA + k, b = document.createElement('button'), lit = save.done.includes(i);
    b.textContent = String(i + 1); b.className = lit ? 'lit' : i === next ? 'now' : '';
    b.disabled = i > next + 2 && !lit; // se pueden saltar dos niveles
    b.setAttribute('aria-label', `Nivel ${i + 1}${lit ? ', completado' : ''}`); b.onclick = () => open(i); return b;
  }));
  town();
}
$('mute').onclick = () => { save.mute = !save.mute; store(); home(area); };
$('data').onclick = () => {
  $('dataNote').textContent = save.pending.length ? 'Hay partidas pendientes de enviar. Se enviarán cuando haya conexión.' : 'Todo enviado.';
  const head = 'nivel | seg | toques | deshacer | pistas | ganado';
  $('stats').textContent = [head, ...save.runs.map(r => [r.level, r.seconds, r.taps, r.undos, r.hints, r.won ? 'sí' : 'no'].join(' | '))].join('\n');
  $<HTMLDialogElement>('dlg').showModal();
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('stats').textContent!); $('copy').textContent = 'Copiado'; } catch { $('copy').textContent = 'Selecciona el texto y cópialo'; } };
home(); void flush();
