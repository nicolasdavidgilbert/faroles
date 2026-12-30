// Sonido de cada barrio, generado con código: un ambiente de fondo en bucle y el timbre de sus faroles.
import { rng } from './engine.ts';

export type Voice = { root: number; scale: number[]; wave: OscillatorType; vol: number; len: number; soft?: number; over?: [number, number]; glide?: number; echo?: number };

export const { VOICES, BEDS, ambience, pitch } = (() => {
const RATE = 24000, LOOP = 20, FADE = 2, TOTAL = LOOP + FADE;
const MAYOR = [0, 2, 4, 7, 9], MENOR = [0, 3, 5, 7, 10];

const VOICES: Record<string, Voice> = {
  clasico: { root: 262, scale: MAYOR, wave: 'triangle', vol: 1, len: 1 },
  invierno: { root: 392, scale: MAYOR, wave: 'sine', vol: .8, len: 1.9, over: [2.76, .3] },          // campanillas
  verano: { root: 294, scale: MAYOR, wave: 'sine', vol: 1.15, len: .8, over: [4, .3] },               // marimba
  apocalipsis: { root: 165, scale: MENOR, wave: 'triangle', vol: 1.3, len: 1.3, over: [1.5, .35] },   // grave y oscuro
  mar: { root: 330, scale: MAYOR, wave: 'sine', vol: 1, len: .9, glide: .62 },                        // burbujas
  otono: { root: 220, scale: MENOR, wave: 'triangle', vol: 1.05, len: 1.4, soft: .05 },               // flauta
  neon: { root: 262, scale: MENOR, wave: 'square', vol: .38, len: .8, echo: .16 },                    // sintetizador
  desierto: { root: 247, scale: [0, 1, 4, 5, 7], wave: 'sawtooth', vol: .5, len: .75, over: [2, .4] }, // cuerda pulsada
  luna: { root: 440, scale: [0, 2, 6, 7, 11], wave: 'sine', vol: .75, len: 1.7, soft: .03, echo: .24 }, // eco espacial
};
const pitch = (v: Voice, n: number) => { const k = Math.min(n, 10); return v.root * 2 ** ((v.scale[k % 5] + 12 * Math.floor(k / 5)) / 12); };

type Curve = [number, number][];
function kit(c: OfflineAudioContext, seed: number) {
  const r = rng(seed), hiss = c.createBuffer(1, RATE * 5, RATE), d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  const shape = (p: AudioParam, pts: Curve) => pts.forEach(([t, v], i) => i ? p.linearRampToValueAtTime(v, t) : p.setValueAtTime(v, t));
  const between = (a: number, b: number) => a + (b - a) * r();
  /** Ruido filtrado; el volumen y el filtro pueden moverse con el tiempo. */
  function noise(type: BiquadFilterType, freq: number | Curve, q: number, vol: number | Curve, at = 0, len = TOTAL) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q;
    if (typeof freq === 'number') f.frequency.value = freq; else shape(f.frequency, freq);
    if (typeof vol === 'number') g.gain.value = vol; else shape(g.gain, vol);
    s.connect(f).connect(g).connect(c.destination); s.start(at, r() * 4); s.stop(Math.min(TOTAL, at + len));
  }
  function ring(type: OscillatorType, freq: number | Curve, vol: number | Curve, at = 0, len = TOTAL) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type;
    if (typeof freq === 'number') o.frequency.value = freq; else shape(o.frequency, freq);
    if (typeof vol === 'number') g.gain.value = vol; else shape(g.gain, vol);
    o.connect(g).connect(c.destination); o.start(at); o.stop(Math.min(TOTAL, at + len));
  }
  const pluck = (type: OscillatorType, f: number, at: number, len: number, vol: number, to = f) => ring(type, [[at, f], [at + len, to]], [[at, 0], [at + .012, vol], [at + len * .3, vol * .35], [at + len, 0]], at, len);
  const tick = (type: BiquadFilterType, f: number, at: number, len: number, vol: number) => noise(type, f, 1.5, [[at, vol], [at + len, 0]], at, len);
  /** Curva lenta y aleatoria entre dos valores: viento, olas… */
  const drift = (lo: number, hi: number, every: number): Curve => Array.from({ length: Math.ceil(TOTAL / every) + 1 }, (_, i) => [i * every, i % 2 ? between((lo + hi) / 2, hi) : between(lo, (lo + hi) / 2)]);
  /** Momentos sueltos, separados entre a y b segundos. */
  const times = (a: number, b: number) => { const out: number[] = []; for (let t = between(.3, a); t < TOTAL - 1.5; t += between(a, b)) out.push(t); return out; };
  return { noise, ring, pluck, tick, drift, times, between };
}
type Kit = ReturnType<typeof kit>;

const BEDS: Record<string, { vol: number; play(k: Kit): void }> = {
  clasico: { vol: .6, play(k) { // noche con grillos y un búho lejano
    k.noise('lowpass', 420, .3, k.drift(.05, .13, 2.5));
    for (const [f, gap, v] of [[4100, .95, .035], [4650, 1.35, .02]]) {
      const pts: Curve = [[0, 0]];
      for (let t = .3; t < TOTAL - 1; t += gap * k.between(.9, 1.25)) for (let j = 0; j < 3; j++) pts.push([t + j * .06, 0], [t + j * .06 + .012, v], [t + j * .06 + .04, 0]);
      k.ring('sine', f, pts);
    }
    for (const t of [6.5, 15.2]) { k.pluck('sine', 392, t, .3, .06, 370); k.pluck('sine', 370, t + .45, .75, .07, 340); }
  } },
  invierno: { vol: .8, play(k) { // viento helado y cristales
    k.noise('bandpass', k.drift(350, 900, 2.2), 2.2, k.drift(.12, .42, 2.2));
    k.noise('bandpass', k.drift(1500, 2300, 3), 9, k.drift(.01, .09, 3));
    for (const t of k.times(2.5, 5)) { const f = [1568, 1760, 2093, 2349][Math.floor(k.between(0, 4))]; k.pluck('sine', f, t, 1.4, .028); k.pluck('sine', f * 1.5, t + .12, 1.2, .018); }
  } },
  verano: { vol: .95, play(k) { // olas que llegan y se retiran
    k.noise('lowpass', 300, .3, .12);
    for (let t = -2; t < TOTAL; t += 5.5) {
      const a = Math.max(0, t), up = t + 2.4, end = t + 6.6;
      k.noise('lowpass', [[a, 500], [up, 2600], [end, 500]], .4, [[a, t < 0 ? .3 : 0], [up, .36], [up + 1.2, .17], [end, 0]], a, end - a);
      k.noise('highpass', 3200, .4, [[Math.max(0, up - .4), 0], [up + .3, .055], [end, 0]], Math.max(0, up - .4), end - up);
    }
  } },
  apocalipsis: { vol: .9, play(k) { // hoguera, viento grave y chispas
    k.noise('lowpass', k.drift(130, 260, 1.7), .8, k.drift(.35, .7, 1.7));
    k.noise('bandpass', 520, .7, k.drift(.03, .1, .5));
    for (const t of k.times(.05, .32)) k.tick('bandpass', k.between(1100, 4200), t, k.between(.008, .035), k.between(.12, .7));
    k.ring('sine', 98, k.drift(.02, .06, 4)); k.ring('sine', 103.8, k.drift(.01, .045, 5));
  } },
  mar: { vol: .85, play(k) { // bajo el agua: corriente, burbujas y una ballena
    k.noise('lowpass', k.drift(260, 620, 2.8), 1, k.drift(.2, .38, 2.8));
    for (const t of k.times(.7, 2.4)) { const n = 2 + Math.floor(k.between(0, 5)); let at = t; for (let j = 0; j < n; j++) { const f = k.between(340, 820); k.pluck('sine', f, at, .1, k.between(.06, .15), f * 1.7); at += k.between(.07, .17); } }
    for (const t of [4, 13.5]) { k.ring('sine', [[t, 210], [t + 1.1, 330], [t + 2.8, 175]], [[t, 0], [t + .7, .05], [t + 1.8, .04], [t + 2.8, 0]], t, 2.8); k.ring('sine', [[t, 420], [t + 1.1, 660], [t + 2.8, 350]], [[t, 0], [t + .7, .012], [t + 2.8, 0]], t, 2.8); }
  } },
  otono: { vol: .7, play(k) { // hojas secas que arrastra la brisa y algún pájaro
    k.noise('bandpass', k.drift(420, 800, 2.6), .6, k.drift(.06, .16, 2.6));
    for (const t of k.times(1.4, 3.6)) for (let j = 0, at = t; j < 16; j++) { k.tick('bandpass', k.between(2600, 6200), at, k.between(.02, .06), .3 * Math.sin((j + 1) / 17 * Math.PI)); at += k.between(.025, .085); }
    for (const t of [3.2, 10.8, 17]) for (let j = 0; j < 3; j++) k.pluck('sine', 2500 - j * 180, t + j * .19, .14, .035, 3050 - j * 260);
  } },
  neon: { vol: .75, play(k) { // lluvia sobre la ciudad y zumbido de los rótulos
    k.noise('bandpass', 2300, .45, k.drift(.1, .16, 2)); k.noise('lowpass', 700, .3, .16);
    for (const t of k.times(.04, .22)) k.tick('bandpass', k.between(1800, 5200), t, .018, k.between(.08, .32));
    for (const [f, v] of [[100, .035], [200, .022], [300, .011]]) k.ring('sawtooth', f, k.drift(v * .6, v, 1.3));
    for (const t of [5.5, 14.6]) k.noise('bandpass', [[t, 320], [t + 2, 900], [t + 4, 300]], 1.2, [[t, 0], [t + 2, .12], [t + 4, 0]], t, 4); // un coche que pasa
  } },
  desierto: { vol: .85, play(k) { // viento de dunas, arena y una cuerda lejana
    k.noise('bandpass', k.drift(170, 420, 3.4), 1.6, k.drift(.2, .6, 3.4));
    k.noise('highpass', 5200, .4, k.drift(.004, .045, 3.4));
    for (const [t, tune] of [[3, [0, 1, 4, 1]], [11.5, [7, 5, 4, 1, 0]]] as [number, number[]][]) tune.forEach((n, j) => { const f = 247 * 2 ** (n / 12); k.pluck('sawtooth', f, t + j * .42, 1, .03); k.pluck('sine', f * 2, t + j * .42, .7, .02); });
  } },
  luna: { vol: .6, play(k) { // acorde flotante y pitidos de radio
    for (const [f, v] of [[165, .05], [165.7, .05], [247.5, .045], [248.3, .045], [370, .04], [494.6, .04], [495.5, .03], [740, .015]]) k.ring('sine', f, k.drift(v * .35, v, 3.7));
    k.noise('bandpass', 900, .5, .012);
    for (const t of [4.2, 9.8, 16.4]) { k.ring('sine', 1480, [[t, 0], [t + .01, .02], [t + .12, .02], [t + .14, 0]], t, .2); k.ring('sine', 1245, [[t + .24, 0], [t + .25, .016], [t + .36, .016], [t + .38, 0]], t + .24, .2); }
  } },
};

/** Prepara el bucle de un barrio fuera del hilo principal, sin salto al repetirse y con un volumen parejo. */
async function ambience(id: string): Promise<AudioBuffer> {
  const bed = BEDS[id], c = new OfflineAudioContext(1, TOTAL * RATE, RATE); bed.play(kit(c, 7 + Object.keys(BEDS).indexOf(id)));
  const raw = (await c.startRendering()).getChannelData(0), n = LOOP * RATE, m = FADE * RATE, out = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), o = out.getChannelData(0);
  let sum = 0, top = 0;
  for (let i = 0; i < n; i++) {
    const a = i < m ? i / m * Math.PI / 2 : 0, v = i < m ? raw[i] * Math.sin(a) + raw[n + i] * Math.cos(a) : raw[i];
    o[i] = v; sum += v * v; top = Math.max(top, Math.abs(v));
  }
  const k = Math.min(.045 / Math.sqrt(sum / n), .4 / top) * bed.vol;
  for (let i = 0; i < n; i++) o[i] *= k;
  return out;
}
return { VOICES, BEDS, ambience, pitch };
})();
