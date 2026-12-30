import { adPrivacy, watchAd } from './ads.ts';
import { armNotices, noticesAllowed, pendingUpdate, pickNews, PUSH, setPush, TIENDA } from './avisos.ts';
import type { NoticePrefs } from './avisos.ts';
import { daily, endless, FIXED, hint, parse, status } from './engine.ts';
import type { Puzzle } from './engine.ts';
import { fit, box, house, lantern, mix, scene, skin, worldAt, worldName, WORLDS, moodOf } from './art.ts';
import type { Mood } from './art.ts';
import { drawArea, drawMarker, MAP, mapNode } from './mapa.ts';
import { areasToGift, CLEAN, countLights, lightsFromRuns, lightsOf, missing, SOLO, streakGift, trio } from './premios.ts';
import type { World } from './art.ts';
import { LEVELS } from './levels.ts';
import { VOICES, ambience, pitch } from './sonido.ts';
import { MIRROR, TUTORIAL } from './tutorial.ts';
import type { Lesson } from './tutorial.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const screen = (id: string) => { for (const x of ['home', 'settings', 'game']) $(x).hidden = x !== id; };
let world: World = WORLDS[0];
function wear(t: World) { // viste la interfaz con los colores del barrio
  world = t; const e = document.documentElement.style;
  for (const [k, v] of Object.entries(skin(t))) e.setProperty('--' + k, v);
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', t.page);
  ambient();
}
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = (k: string) => Math.round(Date.parse(k + 'T00:00:00Z') / 864e5);

// --- App Android (Capacitor): puente nativo sin librerías en la web ---
type Bridge = { isNativePlatform(): boolean; nativePromise(plugin: string, method: string, o?: object): Promise<any>; addListener(plugin: string, event: string, cb: (e: any) => void): void };
const bridge = (window as unknown as { Capacitor?: Bridge }).Capacitor;
const app = bridge?.isNativePlatform() ? bridge : null;

// --- Guardado local ---
type Run = { id: string; conflicts: number; resets: number; level: string; start: string; seconds: number; taps: number; undos: number; hints: number; won: boolean };
type Save = { done: number[]; daily: string; streak: number; mute: boolean; quiet: boolean; plain: boolean; tut: boolean; mir: boolean; player: string; tester: string; pending: string[]; runs: Run[]; tips: number; adPrivacy: boolean; resent: boolean; canal: string; luces: Record<number, number>; regalos: number[]; premios: boolean; avisos: NoticePrefs; seen: string[] };
const save: Save = { done: [], daily: '', streak: 0, mute: false, quiet: false, plain: false, tut: false, mir: false, player: '', tester: '', pending: [], runs: [], tips: 3, adPrivacy: false, resent: false, canal: '', luces: {}, regalos: [], premios: false, avisos: { reto: false, hora: 19, barrio: false, push: false }, seen: [] };
try { Object.assign(save, JSON.parse(localStorage.getItem('faroles') || '{}')); } catch { /* sin guardado previo */ }
if (save.done.length) save.tut = true; // quien ya jugaba no repite el tutorial
if (save.done.some(i => i >= 12)) save.mir = true;
// Hasta la 0.5.0 el servidor podía rechazar tandas enteras: se reenvía una vez todo lo guardado. Repetir no duplica.
if (!save.resent) { save.pending = save.runs.map(r => r.id); save.resent = true; }
// Quien ya jugaba: sus faroles, según sus partidas, y una pista por cada barrio que ya tenía completo.
let welcome = 0;
if (!save.premios) { save.luces = lightsFromRuns(save.runs); save.regalos = areasToGift(save.done, [], 20); welcome = save.regalos.length; save.tips += welcome; save.premios = true; }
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
    if (d) d.close(); else if (!$('game').hidden) $('back').click(); else if (!$('settings').hidden) home(true); else void app.nativePromise('App', 'minimizeApp');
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
function note(freq: number, at = 0, len = 0.35, vol = 0.12, type: OscillatorType = 'triangle', soft = .012, from = freq) {
  if (save.mute) return;
  try {
    audio ||= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(from, t); if (from !== freq) o.frequency.exponentialRampToValueAtTime(freq, t + len * .4);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + soft);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.02);
  } catch { /* sin audio */ }
}
/** Nota n de la escala del barrio, con su timbre. */
function chime(n: number, at: number, len: number, vol: number) {
  const v = VOICES[world.id], f = pitch(v, n), l = len * v.len, one = (t: number, k: number) => {
    note(f, t, l, vol * v.vol * k, v.wave, v.soft, f * (v.glide ?? 1));
    if (v.over) note(f * v.over[0], t, l * .5, vol * v.vol * v.over[1] * k, 'sine');
  };
  one(at, 1); if (v.echo) one(at + v.echo, .35);
}
// Ambiente de fondo: el del barrio que se ve. Empieza con el primer toque, nunca solo.
const beds = new Map<string, Promise<AudioBuffer>>();
let bed: { id: string; src: AudioBufferSourceNode; g: GainNode } | null = null, bedTimer = 0, touched = false;
const wantBed = () => touched && !save.mute && !save.quiet && !adBusy ? world.id : '';
function ambient(wait = 350) { clearTimeout(bedTimer); bedTimer = window.setTimeout(() => void changeBed(), wait); }
async function changeBed() {
  const id = wantBed(); if ((bed?.id ?? '') === id) return;
  try {
    let buffer: AudioBuffer | null = null;
    if (id) {
      audio ||= new AudioContext(); if (audio.state === 'suspended' && !document.hidden) void audio.resume();
      if (!beds.has(id)) beds.set(id, ambience(id)); if (beds.size > 3) beds.delete(beds.keys().next().value!);
      buffer = await beds.get(id)!; if (wantBed() !== id || (bed?.id ?? '') === id) return; // mientras tanto cambió de barrio
    }
    const t = audio!.currentTime, old = bed; bed = null;
    if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, .3); old.src.stop(t + 2); }
    if (buffer) {
      const src = audio!.createBufferSource(), g = audio!.createGain(); src.buffer = buffer; src.loop = true;
      g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(1, t, .5); src.connect(g).connect(audio!.destination); src.start(); bed = { id, src, g };
    }
  } catch { beds.delete(id); /* sin audio */ }
}
function wake() { if (audio?.state === 'suspended') void audio.resume(); if (!touched) { touched = true; ambient(0); } }
addEventListener('pointerup', wake); addEventListener('keydown', wake);
document.addEventListener('visibilitychange', () => { if (document.hidden) void audio?.suspend(); else if (touched) void audio?.resume(); });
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
  spent = 0; t0 = performance.now(); lost = [0, 0];
  clear(); mark();
}
function clear() {
  const n = p.cells.length;
  s = new Int8Array(n); past = []; won = false; wave = 0; focus = -1; cursor = -1;
  shown = new Float32Array(n); from = new Float32Array(n); goal = new Float32Array(n); begin = new Float32Array(n); popAt = new Float32Array(n);
  endFiesta(false); header(); tipButton(); $('tools').hidden = inLesson; $('lessonbar').hidden = !inLesson; $('done').hidden = true; rings.clear();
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
  if (v === 1 && st.conflicts.has(i)) { run.conflicts++; header(); note(150, 0, .22, .12, 'sawtooth'); buzz(35); }
  else if (v === 1) { buzz(10); for (let k = 0; k < Math.min(fresh, 7); k++) chime(k, k * .045, .3, .08); }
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
  run.seconds = Math.round(spent / 1000); run.won = true; gift = 0;
  if (inLesson) { rings.clear(); } else if (isDaily) {
    if (save.daily !== todayKey) {
      const gap = save.daily ? dayNum(todayKey) - dayNum(save.daily) : 99;
      save.streak = gap <= 2 ? save.streak + 1 : 1; // se perdona un día sin jugar
      save.daily = todayKey; if (streakGift(save.streak)) gift = 1;
    }
  } else {
    if (!save.done.includes(level)) save.done.push(level);
    save.luces[level] = (save.luces[level] ?? 0) | lightsOf(run);
    const full = areasToGift(save.done, save.regalos, AREA); save.regalos.push(...full); gift = full.length;
  }
  save.tips += gift;
  mark(); buzz(60); if (isDaily) rearm();
  [0, 2, 3, 5, 7].forEach((k, n) => chime(k, .25 + n * .09, .7, .11));
  coach(''); const mine = run.id;
  if (!inLesson && !isDaily) setTimeout(() => { if (won && run.id === mine && !$('game').hidden) fiesta(); }, calm ? 100 : 1100);
  setTimeout(() => {
    if (!won || run.id !== mine) return;
    $('tools').hidden = $('lessonbar').hidden = true; $('done').hidden = false;
    $('doneTitle').parentElement!.className = inLesson ? 'lesson' : '';
    if (inLesson) {
      $('doneTitle').textContent = '¡Bien!'; $('doneInfo').textContent = queue[lessonAt].good; $('share').hidden = $('remind').hidden = true;
      $('next').textContent = lessonAt < queue.length - 1 ? 'Siguiente' : '¡A jugar!'; resize(); return;
    }
    $('doneTitle').textContent = '¡Barrio encendido!';
    $('doneInfo').textContent = `${run.seconds} s${isDaily ? ` · racha ${save.streak}` : ''}${gift ? ' · +1 pista' : ''}`;
    $('share').hidden = !isDaily; $('remind').hidden = !(app && isDaily && !save.avisos.reto);
    if (!isDaily && areaDone()) $('doneTitle').textContent = `¡${worldName(Math.floor(level / AREA))}, completo!`;
    $('next').textContent = isDaily || lastOfArea() ? 'Ver el mapa' : 'Siguiente'; resize();
  }, calm ? 100 : 750);
}

// --- Los tres faroles del nivel ---
let lost = [0, 0], gift = 0, headRaf = 0, showRaf = 0, showAt = 0, told = 0;
const smooth = (u: number) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const EASY = 5; // en los primeros niveles no se apagan a mitad de partida: se ve al final
function chances() { // lo ya ganado en este nivel no se pierde al repetirlo
  const bits = (save.luces[level] ?? 0) | lightsOf(run); return [!!(bits & SOLO), !!(bits & CLEAN)];
}
function header() { // en la cabecera, a qué se aspira ahora mismo
  const c = $<HTMLCanvasElement>('trio'); c.hidden = inLesson || isDaily; if (c.hidden) return;
  const now = performance.now(), [l, r] = level < EASY ? [true, true] : chances(); let moving = false;
  if (!l && !lost[0]) lost[0] = now; if (!r && !lost[1]) lost[1] = now;
  const g = fit(c, 92, 60); trio(g, world, 46, 50, .92, { c: false, l, r });
  lost.forEach((at, i) => { const u = (now - at) / 800; if (at && u < 1 && !calm) { smoke(g, 46 + (i ? 19 : -19), 30, u); moving = true; } });
  c.setAttribute('aria-label', `Faroles en juego: ${l ? 'sin pistas' : 'sin pistas, perdido'}; ${r ? 'a la primera' : 'a la primera, perdido'}`);
  cancelAnimationFrame(headRaf); if (moving) headRaf = requestAnimationFrame(header);
}
function smoke(g: CanvasRenderingContext2D, x: number, y: number, u: number, k = 1) {
  if (u <= 0 || u >= 1) return; g.fillStyle = '#aab4cf';
  for (let i = 0; i < 5; i++) { g.globalAlpha = .55 * (1 - u); g.beginPath(); g.arc(x + Math.sin(i * 2 + u * 4) * 5 * k, y - u * (18 + i * 5) * k, (2 + u * 4) * k, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
function sparks(g: CanvasRenderingContext2D, x: number, y: number, u: number, n: number, r: number) {
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + i * .7, d = r * (1 - (1 - u) ** 3) * (.6 + i * 37 % 10 / 22); g.globalAlpha = 1 - u; g.fillStyle = i % 3 ? '#ffe39a' : '#ffb347'; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d + u * u * 26, 3.4 - u * 2.4, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
function rest() { // donde se quedan: el hueco de los consejos
  const [l, r] = chances(); $('coach').hidden = true; $('logro').hidden = false; $('trio').style.visibility = 'hidden';
  for (const [id, on, yes] of [['logroL', l, 'Sin pistas'], ['logroR', r, 'A la primera']] as [string, boolean, string][]) { const e = $(id); e.textContent = yes; e.className = on ? 'on' : ''; e.setAttribute('aria-label', yes + (on ? ': conseguido' : ': sin conseguir')); }
  trio(fit($<HTMLCanvasElement>('logroC'), 150, 116), world, 75, 92, 1.5, { c: true, l, r });
}
function endFiesta(stay: boolean) {
  cancelAnimationFrame(showRaf); cancelAnimationFrame(headRaf); $('fiesta').hidden = true; $('trio').style.visibility = '';
  if (stay) rest(); else { $('coach').hidden = false; $('logro').hidden = true; }
}
$('fiesta').onclick = () => { if (performance.now() - showAt > 350) endFiesta(true); }; // un toque la salta
function fiesta() { // van al centro, se encienden de uno en uno y suben
  if (calm) return endFiesta(true);
  showAt = performance.now(); told = 0; $('fiesta').hidden = false; $('trio').style.visibility = 'hidden'; show();
}
function show() {
  const c = $<HTMLCanvasElement>('fiesta'), w = innerWidth, h = innerHeight, t = (performance.now() - showAt) / 1000, dpr = Math.min(devicePixelRatio || 1, 2);
  if (t >= 4.75) return endFiesta(true);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d')!, a = $('trio').getBoundingClientRect(), b = $('coach').getBoundingClientRect(), k = Math.min(1, w / 390, h / 700);
  const [l, r] = chances(), T = [.65, 1.35, 2.05, 2.7], go = smooth(t / .5), back = smooth((t - 4.2) / .5), fade = 1 - back, u = (at: number, len: number) => (t - at) / len;
  const pop = (at: number) => { const v = u(at, .45); return v <= 0 || v >= 1 ? 1 : 1 + .42 * Math.sin(v * Math.PI) * (1 - v * .35); };
  const A = [a.left + 46, a.top + 50, .92], M = [w / 2, h * .465, 3.5 * k], B = [b.left + b.width / 2, b.top + 72, 1.5], P = A.map((v, i) => { const m = v + (M[i] - v) * go; return m + (B[i] - m) * back; }), [x, y, z] = P;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  g.globalAlpha = .84 * smooth(t / .4) * fade; g.fillStyle = '#080d1c'; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  const early = level < EASY, hold = [l || (early && t < T[1]), r || (early && t < T[2])]; // en los primeros, aquí se ve si se apaga
  trio(g, world, x, y, z, { c: t > T[0], l: hold[0], r: hold[1], sc: pop(T[0]), sl: l ? pop(T[1]) : 1, sr: r ? pop(T[2]) : 1, burst: 1 + .5 * Math.max(0, 1 - Math.abs(u(T[0], .5) - .4) * 2.2) });
  sparks(g, x, y - 26 * z, u(T[0], .9), 22, 120 * k);
  if (l) sparks(g, x - 21 * z, y - 17 * z, u(T[1], .8), 14, 75 * k); else if (early) smoke(g, x - 21 * z, y - 24 * z, u(T[1], .8), 2);
  if (r) sparks(g, x + 21 * z, y - 17 * z, u(T[2], .8), 14, 75 * k); else if (early) smoke(g, x + 21 * z, y - 24 * z, u(T[2], .8), 2);
  if (l && r) [-90, 90, 0].forEach((d, i) => sparks(g, w / 2 + d * k, y - (60 + i * 30) * k, u(T[3] + i * .12, .9), 18, 110 * k));
  const say = (s: string, px: number, py: number, size: number, color: string, at: number, align: CanvasTextAlign = 'center') => {
    const o = smooth(u(at, .25)) * fade; if (!o) return; g.globalAlpha = o; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    g.font = `700 ${size}px "Trebuchet MS","Fira Sans",system-ui,sans-serif`; const over = Math.min(1, (w - 28) / g.measureText(s).width); if (over < 1) g.font = `700 ${size * over}px "Trebuchet MS","Fira Sans",system-ui,sans-serif`; g.fillText(s, px, py); g.globalAlpha = 1;
  };
  const many = (n: number, one: string, more: string) => n > 1 ? `Con ${n} ${more}` : `Con ${one}`;
  say(areaDone() ? `¡${worldName(Math.floor(level / AREA))}, completo!` : '¡Barrio encendido!', w / 2, M[1] - 196 * k, 29 * k, world.accent, T[0]);
  ([[l, 'Sin pistas', many(run.hints, 'una pista', 'pistas'), T[1], 48], [r, 'A la primera', many(run.conflicts, 'un error', 'errores'), T[2], 82]] as [boolean, string, string, number, number][]).forEach(([ok, yes, no, at, d]) => {
    const o = smooth(u(at, .25)) * fade, px = w / 2 - 67, py = M[1] + d * k; if (!o) return;
    g.globalAlpha = o; g.fillStyle = ok ? '#ffcf3f' : '#66739a'; g.beginPath(); g.arc(px, py, 10, 0, 7); g.fill(); g.strokeStyle = ok ? '#2b1c05' : '#101c33'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath();
    if (ok) { g.moveTo(px - 5, py); g.lineTo(px - 1, py + 4); g.lineTo(px + 5, py - 4); } else { g.moveTo(px - 4, py); g.lineTo(px + 4, py); } g.stroke(); g.globalAlpha = 1;
    say(ok ? yes : no, px + 20, py + 1, 19, ok ? '#ffffff' : '#aab4cf', at, 'left');
  });
  say(l && r ? '¡Los tres faroles!' : 'Repítelo cuando quieras para encenderlo'.replace(/lo$/, l || r ? 'lo' : 'los'), w / 2, M[1] + 130 * k, l && r ? 24 : 16, l && r ? world.accent : '#d5dbec', T[3]);
  if (gift) say('Has ganado una pista', w / 2, M[1] + 164 * k, 18, '#ffe39a', T[3] + .15);
  const sound = [() => chime(4, 0, .7, .13), () => l ? chime(6, 0, .5, .11) : note(196, 0, .15, .05), () => r ? chime(7, 0, .5, .11) : note(196, 0, .15, .05), () => { if (l && r) [7, 9, 11].forEach((n, i) => chime(n, i * .09, .7, .1)); }];
  while (told < 4 && t > T[told]) sound[told++]();
  showRaf = requestAnimationFrame(show);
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
  scene(g, world, 390, c.height / r, 5, lit, !save.plain); scene.front(g, world, 390, c.height / r, 0);
}
const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
const beside = (i: number) => [i % p.w ? i - 1 : -1, i % p.w < p.w - 1 ? i + 1 : -1, i - p.w, i + p.w].filter(j => p.cells[j] === '.');
let blinking = -1; // de vez en cuando parpadea una casa; el resto del tiempo el tablero está quieto
if (!calm) setInterval(() => {
  if ($('game').hidden || document.hidden || save.plain || won || !p) return;
  const all = p.cells.flatMap((c, i) => c === '#' || (c >= '0' && c <= '4') ? [i] : []); if (!all.length) return;
  blinking = all[Math.floor(Math.random() * all.length)]; draw(); setTimeout(() => { blinking = -1; draw(); }, 140);
}, 1900);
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
      let mood: Mood | '' = '';
      if (!save.plain) { mood = won ? 'happy' : moodOf(state, beside(i).some(j => st.lit.has(j))); if (i === blinking && mood !== 'happy') mood = `${mood}zz` as Mood; if (mood === 'happy') glow = Math.max(glow, .55); }
      house(g, x, y - lift, z, i * 7 + level, glow, k < 0 ? '' : c, state, world, mood);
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
  adBusy = true; tipButton(); ambient(0);
  const r = await watchAd(app, { muted: save.mute, wanted: here, onReward: () => { save.tips++; store(); }, onPrivacy: () => { save.adPrivacy = true; store(); } });
  adBusy = false; tipButton(); ambient(0);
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
  run.hints++; header(); save.tips--; store(); tipButton();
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
$('next').onclick = () => { if (inLesson) { if (lessonAt < queue.length - 1) { lessonAt++; startLesson(); } else endLessons(); } else if (isDaily || lastOfArea()) home(); else open(level + 1); };
$('share').onclick = async () => {
  const rows = p.rows.map((r, y) => [...r].map((c, x) => c === '.' ? '🟨' : c === '/' || c === '\\' ? '🪞' : (x + y) % 2 ? '🏠' : '🏡').join('')).join('\n');
  const text = `Faroles ${todayKey}\n🏮 ${run.seconds} s · pistas: ${run.hints} · racha: ${save.streak}\n${rows}`;
  try { if (app) await app.nativePromise('Share', 'share', { text }); else if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); $('share').textContent = 'Copiado'; setTimeout(() => { $('share').textContent = 'Compartir'; }, 1500); } } catch { /* cancelado */ }
};
document.addEventListener('visibilitychange', () => {
  if ($('game').hidden || won) return;
  if (document.hidden) { spent += performance.now() - t0; run.seconds = Math.round(spent / 1000); mark(); } else t0 = performance.now();
});
addEventListener('resize', () => { resize(); if (!$('settings').hidden) lane(); });
new ResizeObserver(() => { if (!$('home').hidden && laid !== $('sky').clientWidth + 'x' + $('sky').clientHeight) home(true); }).observe($('sky'));

// --- Mapa: pantalla principal ---
const AREA = 20;
let laid = '', area = 0, areas = 9, mapK = 1, mapKey = '', mapTop = 0, stood = -1, walk = 0, airRaf = 0, tileRaf = 0;
const tiles = new Map<number, HTMLElement>();
function firstPending() { const s = new Set(save.done); let i = 0; while (s.has(i)) i++; return i; }
const areaTop = (a: number) => MAP.TOP + (areas - 1 - a) * MAP.H; // sin escalar
const spot = (level: number): [number, number] => { const a = Math.floor(level / AREA), [x, y] = mapNode(a, level % AREA); return [x * mapK, (areaTop(a) + y) * mapK]; };
function tile(a: number, next: number, done: Set<number>) {
  const top = a === areas - 1 ? MAP.TOP : 0, h = MAP.H + top + (a ? 0 : MAP.BOTTOM), d = document.createElement('div'), c = document.createElement('canvas');
  d.className = 'tile'; d.style.top = (areaTop(a) - top) * mapK + 'px';
  const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(MAP.W * mapK * r); c.width = w; c.height = Math.round(h * mapK * r); c.style.width = '100%'; c.style.height = h * mapK + 'px';
  const g = c.getContext('2d')!; g.scale(w / MAP.W, w / MAP.W); g.translate(0, top); drawArea(g, a, { done: i => done.has(i), got: i => save.luces[i] ?? 0, next, last: a === areas - 1 });
  d.append(c, ...Array.from({ length: AREA }, (_, k) => {
    const i = a * AREA + k, b = document.createElement('button'), [x, y] = mapNode(a, k), lit = done.has(i);
    b.style.cssText = `left:${x * mapK}px;top:${(y + top + 2) * mapK}px;width:${Math.min(76, 72 * mapK)}px;height:${Math.min(76, 72 * mapK)}px`; b.dataset.level = String(i + 1);
    b.disabled = i > next + 2 && !lit; // se pueden saltar dos niveles
    b.setAttribute('aria-label', `Nivel ${i + 1}${lit ? `, completado, ${countLights(save.luces[i] ?? 0)} de 3 faroles` : i === next ? ', el siguiente' : b.disabled ? ', bloqueado' : ''}`); b.onclick = () => lit ? void card(i) : void open(i); return b;
  }));
  return d;
}
/** Pone los barrios que se ven; los cercanos, de uno en uno para no frenar el dedo. */
function place(all = false) {
  cancelAnimationFrame(tileRaf);
  const sky = $('sky'), top = sky.scrollTop / mapK, h = sky.clientHeight / mapK, next = firstPending(), done = new Set(save.done), span = (a: number) => [areaTop(a) - (a === areas - 1 ? MAP.TOP : 0), areaTop(a) + MAP.H + (a ? 0 : MAP.BOTTOM)];
  let more = false, one = all;
  for (let a = 0; a < areas; a++) {
    const [y0, y1] = span(a), seen = y1 > top && y0 < top + h, near = y1 > top - 450 && y0 < top + h + 450;
    if (near && !tiles.has(a)) { if (seen || one) { const d = tile(a, next, done); tiles.set(a, d); $('world').append(d); one = all; } else more = true; }
    else if (!near && tiles.has(a) && (y1 < top - 1100 || y0 > top + h + 1100)) { tiles.get(a)!.remove(); tiles.delete(a); }
  }
  if (more) tileRaf = requestAnimationFrame(() => { tileRaf = requestAnimationFrame(() => { if (!$('home').hidden) place(true); }); });
  const mid = Math.min(areas - 1, Math.max(0, areas - 1 - Math.floor((top + h * .5 - MAP.TOP) / MAP.H)));
  area = mid; if (worldAt(mid) !== world) wear(worldAt(mid));
  const lit = save.done.filter(i => Math.floor(i / AREA) === mid).length;
  $('areaName').textContent = worldName(mid); $('lead').textContent = `${lit} de ${AREA}`;
  $('find').hidden = Math.abs(spot(next)[1] - (sky.scrollTop + sky.clientHeight * .5)) < sky.clientHeight * .75;
}
let placing = 0;
$('sky').addEventListener('scroll', () => { mapTop = $('sky').scrollTop; if (!placing) placing = requestAnimationFrame(() => { placing = 0; if (!$('home').hidden) place(); }); }, { passive: true });
const center = (level: number) => Math.max(0, spot(level)[1] - $('sky').clientHeight * .47);
$('find').onclick = () => $('sky').scrollTo({ top: center(firstPending()), behavior: calm ? 'auto' : 'smooth' });
function stand(x: number, y: number) { $('here').style.transform = `translate(${x - 65 * mapK}px,${y - 85 * mapK}px)`; }
function marker(level: number) { const c = $<HTMLCanvasElement>('here'), g = fit(c, 130 * mapK, 130 * mapK); g.scale(mapK, mapK); drawMarker(g, worldAt(Math.floor(level / AREA)), String(level + 1)); }
function home(keep = false) { // «keep»: volver a donde estabas mirando
  ticket++; cancelAnimationFrame(walk); endFiesta(false);
  screen('home'); $('hello').hidden = true;
  const sky = $('sky'), n = save.done.length, next = firstPending(), today = save.daily === dayKey(), last = Math.floor(next / AREA);
  const alive = save.daily && dayNum(dayKey()) - dayNum(save.daily) <= 2 ? save.streak : 0;
  laid = sky.clientWidth + 'x' + sky.clientHeight; mapK = sky.clientWidth / MAP.W; areas = Math.ceil((last + 2) / WORLDS.length) * WORLDS.length;
  const key = [save.done.length, next, mapK, areas, Object.values(save.luces).reduce((a, b) => a + b, 0)].join();
  if (key !== mapKey) { mapKey = key; tiles.forEach(t => t.remove()); tiles.clear(); $('world').style.height = (MAP.TOP + areas * MAP.H + MAP.BOTTOM) * mapK + 'px'; }
  sky.scrollTop = keep && mapTop ? mapTop : center(next); mapTop = sky.scrollTop; place();
  marker(next); stand(...spot(next));
  if (stood >= 0 && next > stood && !keep && !calm) { // la luz avanza por el camino hasta el nivel nuevo
    const from = Math.max(stood, next - 4), t = performance.now() + 250, each = 380;
    const step = (now: number) => {
      const v = Math.min(next - from, Math.max(0, now - t) / each), i = Math.min(next - 1, from + Math.floor(v)), f = v - (i - from), e = f * f * (3 - 2 * f), a = spot(i), b = spot(i + 1);
      const bend = Math.abs(a[0] - b[0]) < 12 && a[1] - b[1] < 140 * mapK ? Math.sin(e * Math.PI) * 33 * mapK * (a[0] > sky.clientWidth / 2 ? 1 : -1) : 0;
      stand(a[0] + (b[0] - a[0]) * e + bend, a[1] + (b[1] - a[1]) * e); if (v < next - from && !$('home').hidden) walk = requestAnimationFrame(step);
    };
    step(t);
  }
  stood = next;
  void getLevel(next);
  $('play').textContent = n ? `Seguir en el nivel ${next + 1}` : 'Empezar';
  $('play').onclick = () => open(next);
  $('daily').textContent = (today ? 'Reto de hoy completado' : 'Reto de hoy') + (alive ? ` · racha ${alive}` : '');
  $('daily').onclick = () => open(0, true);
  air();
}
function air() { // nieve, hojas, burbujas… sobre los barrios que se ven
  cancelAnimationFrame(airRaf); const c = $<HTMLCanvasElement>('air'), sky = $('sky'), w = sky.clientWidth, h = sky.clientHeight; if (!w || !h) return;
  const r = Math.min(devicePixelRatio || 1, 1.5), g = c.getContext('2d')!; c.width = w * r; c.height = h * r; c.style.width = w + 'px'; c.style.height = h + 'px';
  let was = 0, clean = true;
  const step = (now: number) => {
    if ($('home').hidden) return; if (!calm) airRaf = requestAnimationFrame(step); if (now - was < 30) return; was = now;
    if (!clean) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); clean = true; }
    for (const a of tiles.keys()) {
      const t = worldAt(a), y = areaTop(a) * mapK - sky.scrollTop; if (!t.front || y > h || y + MAP.H * mapK < 0) continue;
      g.setTransform(r * mapK, 0, 0, r * mapK, 0, y * r); g.save(); g.beginPath(); g.rect(0, 0, MAP.W, MAP.H - 50); g.clip(); scene.front(g, t, MAP.W, MAP.H - 50, calm ? 0 : now / 1000); g.restore(); clean = false;
    }
  };
  step(performance.now());
}
async function card(i: number) { // ficha de un nivel superado
  const t = worldAt(Math.floor(i / AREA)), mine = ticket, rows = await getLevel(i); if (mine !== ticket) return;
  const best = Math.min(...save.runs.filter(r => r.won && r.level === String(i + 1)).map(r => r.seconds)), q = parse(rows);
  $('fichaName').textContent = `Nivel ${i + 1}`; $('fichaInfo').textContent = `${worldName(Math.floor(i / AREA))} · ${Number.isFinite(best) ? `tu mejor tiempo: ${best} s` : 'completado'}`;
  const z = Math.floor(150 / Math.max(q.w, q.h)), g = fit($<HTMLCanvasElement>('fichaBoard'), z * q.w, z * q.h);
  q.cells.forEach((c, k) => {
    const x = k % q.w * z, y = Math.floor(k / q.w) * z, m = c === '/' || c === '\\';
    if (c === '.' || m) { g.fillStyle = m ? mix(t.page, t.tile, .5) : t.tile; box(g, x + 1, y + 1, z - 2, z - 2, z * .14); g.fill(); }
    if (m) { g.strokeStyle = '#d8f3ff'; g.lineWidth = z * .12; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + z * .22, y + z * (c === '/' ? .78 : .22)); g.lineTo(x + z * .78, y + z * (c === '/' ? .22 : .78)); g.stroke(); }
    else if (c !== '.') house(g, x, y, z, k * 7 + i, 1, c === '#' ? '' : c, save.plain ? '' : 'ok', t, save.plain ? '' : 'happy');
  });
  const got = save.luces[i] ?? 0; trio(fit($<HTMLCanvasElement>('fichaLuces'), 190, 96), t, 95, 84, 1.7, { c: true, l: !!(got & SOLO), r: !!(got & CLEAN) }); $('fichaFalta').textContent = missing(got);
  const d = $<HTMLDialogElement>('ficha'); $('again').onclick = () => { d.close(); void open(i); }; d.showModal();
}
$('ficha').addEventListener('click', e => { if (e.target === $('ficha')) $<HTMLDialogElement>('ficha').close(); });

// --- Ajustes ---
function lane() { // una calle del barrio actual: se enciende con el sonido
  const c = $<HTMLCanvasElement>('lane'), w = c.parentElement!.clientWidth - 36, g = fit(c, w, 112), k = w / 390;
  g.scale(k, k); scene(g, world, 390, 112 / k, 5, save.mute ? 0 : 5);
}
function settings() {
  ticket++; screen('settings');
  $('mute').setAttribute('aria-checked', String(!save.mute)); $('muteInfo').textContent = save.mute ? 'Apagado, también la vibración.' : 'Encendido, con vibración.';
  $('faces').setAttribute('aria-checked', String(!save.plain)); $('facesInfo').textContent = save.plain ? 'Solo se ven los números.' : 'Te dicen cómo va cada casa.';
  const bg = !save.mute && !save.quiet; $('quiet').setAttribute('aria-checked', String(bg)); $<HTMLButtonElement>('quiet').disabled = save.mute; $('quietInfo').textContent = save.mute ? 'Necesita el sonido encendido.' : bg ? 'Cada barrio suena distinto.' : 'Apagado.';
  const a = save.avisos, on = [a.reto && `reto a las ${a.hora}:00`, a.barrio && 'volver al barrio', a.push && 'novedades'].filter(Boolean).join(', ');
  $('alertsInfo').textContent = on ? on[0].toUpperCase() + on.slice(1) + '.' : 'Apagados.';
  $('version').textContent = 'Faroles __VERSION__'; lane();
}
$('gear').onclick = () => { showUpdate(); settings(); void readFeed().catch(() => {}); };
$('leave').onclick = () => home(true);
$('mute').onclick = () => { save.mute = !save.mute; store(); settings(); chime(3, 0, .35, .12); ambient(0); };
$('faces').onclick = () => { save.plain = !save.plain; store(); settings(); };
$('quiet').onclick = () => { save.quiet = !save.quiet; store(); settings(); ambient(0); };
$('priv').onclick = $('hello').onclick = () => {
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
async function joinChannel(): Promise<boolean> { // Google pide no repetir la suscripción más de una vez al mes
  const month = dayKey().slice(0, 7); if (save.canal === month) return true;
  try { await app!.nativePromise('Novedades', 'subscribe'); save.canal = month; store(); return true; } catch { return false; }
}
function registerPush(): Promise<boolean> { // activada de verdad solo cuando Google entrega el código y acepta el canal
  save.canal = '';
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
let newsAt = -Infinity, fresher: { version: string; link: string } | null = null;
const DOWNLOAD = 'https://faroles.nicogilbert.es/android', install = () => ({ version: '__VERSION__', app: !!app, store: TIENDA });
async function readFeed() { // lo que hay publicado ahora; lanza si no hay conexión
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 6000);
  try {
    const r = await fetch((app ? 'https://faroles.nicogilbert.es' : '') + '/avisos.json', { cache: 'no-store', signal: stop.signal });
    if (!r.ok) throw Error(String(r.status));
    const data = await r.json(); fresher = pendingUpdate(data, install()); showUpdate(true); return data;
  } finally { clearTimeout(t); }
}
async function checkNews() {
  if (performance.now() - newsAt < 36e5 || !location.protocol.startsWith('http')) return;
  newsAt = performance.now();
  try {
    const n = pickNews(await readFeed(), { ...install(), seen: save.seen, today: dayKey() });
    if (n) showNews(n);
  } catch { newsAt = -Infinity; /* sin conexión: se mira la próxima vez */ }
}
function showUpdate(checked = false) { // fila «Actualizar» de Ajustes
  $('update').classList.toggle('new', !!fresher);
  $('updateInfo').textContent = fresher ? `Ya está la ${fresher.version}. Tienes la __VERSION__.` : checked ? 'Faroles __VERSION__, al día.' : 'Tienes Faroles __VERSION__.';
}
$('update').hidden = !app || TIENDA !== 'apk'; $('version').hidden = !$('update').hidden;
$('update').onclick = () => { location.href = fresher?.link ?? DOWNLOAD; }; // la app abre los enlaces de fuera en el navegador
/** Al tocar un mensaje nuestro: si hay versión nueva, a descargarla; si no, al juego. */
async function openPush(go: unknown) {
  try { await readFeed(); } catch { /* sin conexión: se abre el juego */ }
  if (fresher) location.href = fresher.link; else follow(go);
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
    app.addListener('PushNotifications', 'registration', () => void joinChannel().then(ok => pushDone(ok)));
    app.addListener('PushNotifications', 'registrationError', () => pushDone(false));
    app.addListener('PushNotifications', 'pushNotificationActionPerformed', e => void openPush(e?.notification?.data?.go));
    app.addListener('PushNotifications', 'pushNotificationReceived', async e => { // con el juego abierto Android no la muestra
      const text = [e?.title, e?.body].filter(x => typeof x === 'string' && x).join('. ').slice(0, 300);
      if (!text) return;
      try { await readFeed(); } catch { /* sin conexión: solo el texto */ }
      showNews({ id: 'push', text, button: fresher ? 'Actualizar' : '', link: fresher?.link ?? '' });
    });
    if (save.avisos.push) void noticesAllowed(app).then(ok => { if (ok) void setPush(app, true); });
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rearm(); void checkNews(); } });
home();
if (!save.tut && !save.runs.length) { // primera vez: directo al tutorial y, al acabar, al nivel 1
  $('hello').hidden = false; teach(TUTORIAL, () => { $('hello').hidden = true; void open(0); });
}
if (welcome) { showNews({ id: 'regalo', text: `Cada nivel tiene ahora tres faroles. Por los barrios que ya habías completado te ${welcome > 1 ? `regalamos ${welcome} pistas` : 'regalamos una pista'}.`, button: '', link: '' }); store(); }
void flush(); rearm(); void checkNews();
