// Tres faroles por nivel: el grande por superarlo y dos pequeños, sin pistas y a la primera. Se ganan por separado y no se pierden.
import { lantern, mix, pen } from './art.ts';
import type { World } from './art.ts';

export const SOLO = 2, CLEAN = 4; // sin pistas · a la primera (nunca dos faroles alumbrándose)
type Played = { level: string; won: boolean; hints: number; conflicts: number };
export const lightsOf = (r: { hints: number; conflicts: number }) => (r.hints ? 0 : SOLO) | (r.conflicts ? 0 : CLEAN);
/** Lo que ya ganó quien jugaba antes de existir los faroles, según las partidas guardadas en su móvil. */
export function lightsFromRuns(runs: Played[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const r of runs) if (r.won && /^\d+$/.test(r.level)) { const i = Number(r.level) - 1; out[i] = (out[i] ?? 0) | lightsOf({ hints: r.hints || 0, conflicts: r.conflicts || 0 }); }
  return out;
}
export const countLights = (bits: number) => 1 + (bits & SOLO ? 1 : 0) + (bits & CLEAN ? 1 : 0);
/** Barrios completos que aún no han dado su pista. */
export function areasToGift(done: number[], given: number[], size: number): number[] {
  const n = new Map<number, number>();
  for (const i of new Set(done)) n.set(Math.floor(i / size), (n.get(Math.floor(i / size)) ?? 0) + 1);
  return [...n].filter(([a, c]) => c === size && !given.includes(a)).map(([a]) => a).sort((a, b) => a - b);
}
export const streakGift = (streak: number) => streak > 0 && streak % 7 === 0;
/** Cómo encender lo que falta. */
export function missing(bits: number): string {
  const a = [bits & SOLO ? '' : 'sin pistas', bits & CLEAN ? '' : 'sin que dos faroles se alumbren'].filter(Boolean);
  return a.length ? `Para encender ${a.length > 1 ? 'los que faltan' : 'el que falta'}, termínalo ${a.join(' y ')}.` : 'Tienes los tres faroles.';
}

export type Trio = { c: boolean; l: boolean; r: boolean; sc?: number; sl?: number; sr?: number; burst?: number; base?: string; glow?: string };
const unlit = new Map<string, HTMLCanvasElement>();
/** Dibuja los tres; (x, y) es el pie del grande y k la escala: con 1, el grande mide 42. */
export function trio(g: CanvasRenderingContext2D, t: World, x: number, y: number, k: number, o: Trio) {
  const lean = 14 * Math.PI / 180, gap = 17 * k, glow = o.glow ?? t.glow, base = o.base ?? t.page;
  const one = (px: number, s: number, turn: number, on: boolean, pop = 1) => {
    g.save(); g.translate(px, y); g.rotate(turn); g.scale(pop, pop); g.translate(0, -s * .464);
    if (on) lantern(g, -s / 2, -s / 2, s, 1, false, t);
    else {
      let c = unlit.get(t.id + base);
      if (!c) {
        c = document.createElement('canvas'); c.width = c.height = 160; const q = c.getContext('2d')!;
        lantern(q, 25, 25, 110, 1, false, t); q.globalCompositeOperation = 'source-atop'; q.fillStyle = mix(base, '#a3adc8', .5) + 'd8'; q.fillRect(0, 0, 160, 160); unlit.set(t.id + base, c);
      }
      const z = 160 * s / 110; g.drawImage(c, -z / 2, -z / 2, z, z);
    }
    g.restore();
  };
  pen.use(g); // el brillo, detrás de los tres
  if (o.c) pen.glowAt(x, y - 24 * k, 44 * k * (o.burst ?? 1), glow, .75);
  if (o.l) pen.glowAt(x - gap - 4 * k, y - 14 * k, 29 * k, glow, .75);
  if (o.r) pen.glowAt(x + gap + 4 * k, y - 14 * k, 29 * k, glow, .75);
  g.fillStyle = '#00000045';
  for (const [d, w] of [[-gap, 8], [0, 14], [gap, 8]]) { g.beginPath(); g.ellipse(x + d, y + k, w * k, 2.6 * k, 0, 0, 7); g.fill(); }
  one(x - gap, 28 * k, -lean, o.l, o.sl); one(x + gap, 28 * k, lean, o.r, o.sr); one(x, 42 * k, 0, o.c, o.sc);
  pen.use(g);
}
