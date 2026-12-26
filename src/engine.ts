// Reglas puras del juego: sin DOM, para poder probarlas y generar niveles.
// Mapa: '.' calle, '#' casa sin número, '0'-'4' casa con número, '/' y '\' espejos.

export type Reason = 'clue' | 'only';
export type Clue = { cell: number; n: number; adj: number[] };
export type Puzzle = {
  rows: string[]; w: number; h: number; cells: string[];
  streets: number[];
  see: Map<number, number>[]; // calles visibles desde cada calle -> distancia
  rays: number[][][];         // recorrido de la luz en las cuatro direcciones
  clues: Clue[];
  selfSee: boolean;
};
export type GenOptions = { size: number; walls: number; mirrors: number; keepClues: number };

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function parse(rows: string[]): Puzzle {
  const h = rows.length, w = rows[0].length, cells = rows.join('').split('');
  const streets: number[] = [], clues: Clue[] = [];
  const see: Map<number, number>[] = cells.map(() => new Map());
  const rays: number[][][] = cells.map(() => []);
  let selfSee = false;
  cells.forEach((c, i) => {
    const x0 = i % w, y0 = Math.floor(i / w);
    if (c >= '0' && c <= '4') {
      const adj: number[] = [];
      for (const [dx, dy] of DIRS) {
        const x = x0 + dx, y = y0 + dy;
        if (x >= 0 && y >= 0 && x < w && y < h && cells[y * w + x] === '.') adj.push(y * w + x);
      }
      clues.push({ cell: i, n: Number(c), adj });
    }
    if (c !== '.') return;
    streets.push(i);
    for (const dir of DIRS) {
      let [dx, dy] = dir, x = x0 + dx, y = y0 + dy, dist = 1;
      const ray = [i];
      while (x >= 0 && y >= 0 && x < w && y < h) {
        const j = y * w + x, d = cells[j];
        if (j === i) { selfSee = true; break; }
        if (d === '.') { if (!see[i].has(j) || see[i].get(j)! > dist) see[i].set(j, dist); }
        else if (d === '/') [dx, dy] = [-dy, -dx];
        else if (d === '\\') [dx, dy] = [dy, dx];
        else break;
        ray.push(j);
        x += dx; y += dy; dist++;
      }
      rays[i].push(ray);
    }
  });
  return { rows, w, h, cells, streets, see, rays, clues, selfSee };
}

// --- Estado de la partida: 0 vacío, 1 farol, 2 marca de "aquí no" ---

export function status(p: Puzzle, s: ArrayLike<number>) {
  const lit = new Set<number>(), conflicts = new Set<number>();
  for (const i of p.streets) if (s[i] === 1) {
    lit.add(i);
    for (const j of p.see[i].keys()) { lit.add(j); if (s[j] === 1) conflicts.add(i); }
  }
  const clues = p.clues.map(c => {
    const have = c.adj.filter(j => s[j] === 1).length;
    return have === c.n ? 'ok' : have > c.n ? 'over' : 'under';
  });
  const won = lit.size === p.streets.length && conflicts.size === 0 && clues.every(c => c === 'ok');
  return { lit, conflicts, clues, won };
}

// --- Solver: a[i] = 1 farol, -1 sin farol, 0 desconocido ---

export function propagate(p: Puzzle, a: Int8Array, onLamp?: (i: number, why: Reason) => boolean): boolean {
  let stop = false;
  const lamp = (i: number, why: Reason): boolean => {
    if (a[i] === -1) return false;
    if (a[i] === 1) return true;
    a[i] = 1;
    if (onLamp && onLamp(i, why)) stop = true;
    return true;
  };
  for (let changed = true; changed && !stop;) {
    changed = false;
    const before = a.slice();
    for (const i of p.streets) if (a[i] === 1) {
      for (const j of p.see[i].keys()) { if (a[j] === 1) return false; a[j] = -1; }
    }
    for (const c of p.clues) {
      const on = c.adj.filter(j => a[j] === 1).length, free = c.adj.filter(j => a[j] === 0);
      if (on > c.n || on + free.length < c.n) return false;
      if (on === c.n) free.forEach(j => { a[j] = -1; });
      else if (on + free.length === c.n) for (const j of free) { if (!lamp(j, 'clue')) return false; if (stop) return true; }
    }
    for (const i of p.streets) {
      if (a[i] === 1) continue;
      let lit = false, count = a[i] === 0 ? 1 : 0, last = i;
      for (const j of p.see[i].keys()) {
        if (a[j] === 1) { lit = true; break; }
        if (a[j] === 0) { count++; last = j; }
      }
      if (lit) continue;
      if (count === 0) return false;
      if (count === 1) { if (!lamp(last, 'only')) return false; if (stop) return true; }
    }
    for (let i = 0; i < a.length; i++) if (a[i] !== before[i]) { changed = true; break; }
  }
  return true;
}

export function solutions(p: Puzzle, limit = 2): number[][] {
  const out: number[][] = [];
  const go = (a: Int8Array) => {
    if (out.length >= limit || !propagate(p, a)) return;
    const next = p.streets.find(i => a[i] === 0);
    if (next === undefined) { out.push(p.streets.filter(i => a[i] === 1)); return; }
    for (const v of [1, -1]) { const b = a.slice(); b[next] = v; go(b); }
  };
  go(new Int8Array(p.cells.length));
  return out;
}

// Dificultad por deducción. null = habría que adivinar, así que no sirve.
export function grade(p: Puzzle): { hard: number; score: number } | null {
  const a = new Int8Array(p.cells.length);
  let hard = 0;
  if (!propagate(p, a)) return null;
  while (p.streets.some(i => a[i] === 0)) {
    let found = false;
    for (const i of p.streets) {
      if (a[i] !== 0) continue;
      for (const v of [1, -1]) {
        const b = a.slice(); b[i] = v;
        if (!propagate(p, b)) { a[i] = -v; found = true; break; }
      }
      if (found) break;
    }
    if (!found || !propagate(p, a)) return null;
    hard++;
  }
  return { hard, score: hard * 12 + p.streets.length };
}

export type Hint = { cell: number; kind: 'wrong' | Reason | 'think' };
export function hint(p: Puzzle, s: ArrayLike<number>): Hint | null {
  const sol = new Set(solutions(p, 1)[0]);
  for (const i of p.streets) {
    if ((s[i] === 1 && !sol.has(i)) || (s[i] === 2 && sol.has(i))) return { cell: i, kind: 'wrong' };
  }
  const a = new Int8Array(p.cells.length);
  for (const i of p.streets) a[i] = s[i] === 1 ? 1 : s[i] === 2 ? -1 : 0;
  let res: Hint | null = null;
  propagate(p, a, (cell, kind) => { res = { cell, kind }; return true; });
  if (res) return res;
  const left = [...sol].find(i => s[i] !== 1);
  return left === undefined ? null : { cell: left, kind: 'think' };
}

// --- Generador determinista: misma semilla, mismo nivel ---

export function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(xs: T[], rand: () => number): T[] {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  return xs;
}
const toRows = (c: string[], n: number) => Array.from({ length: n }, (_, y) => c.slice(y * n, y * n + n).join(''));

export function generate(rand: () => number, o: GenOptions): string[] | null {
  const n = o.size, total = n * n, c: string[] = Array(total).fill('.');
  const order = shuffle([...Array(total).keys()], rand);
  let placed = 0;
  for (const i of order) { // casas con simetría de giro: se ven más ordenadas
    if (placed >= o.walls) break;
    if (c[i] !== '.') continue;
    c[i] = '#'; placed++;
    if (c[total - 1 - i] === '.') { c[total - 1 - i] = '#'; placed++; }
  }
  let m = 0;
  for (const i of order) if (m < o.mirrors && c[i] === '.') { c[i] = rand() < 0.5 ? '/' : '\\'; m++; }
  const base = parse(toRows(c, n));
  if (base.selfSee) return null;
  const lamps = new Set<number>(), lit = new Set<number>();
  for (const i of shuffle([...base.streets], rand)) if (!lit.has(i)) {
    lamps.add(i); lit.add(i); base.see[i].forEach((_, j) => lit.add(j));
  }
  if (o.mirrors) { // cada espejo debe desviar luz en la solución
    const used = new Set<number>();
    for (const i of lamps) for (const ray of base.rays[i]) ray.forEach((j, k) => { if (c[j] !== '.' && k < ray.length - 1) used.add(j); });
    if (used.size < o.mirrors) return null;
  }
  const walls: number[] = [];
  c.forEach((v, i) => {
    if (v !== '#') return;
    walls.push(i);
    const x = i % n, y = Math.floor(i / n);
    c[i] = String(DIRS.filter(([dx, dy]) => x + dx >= 0 && x + dx < n && y + dy >= 0 && y + dy < n && lamps.has((y + dy) * n + x + dx)).length);
  });
  if (!grade(parse(toRows(c, n)))) return null;
  let left = walls.length;
  for (const i of shuffle(walls, rand)) {
    if (left <= o.keepClues) break;
    const old = c[i]; c[i] = '#';
    if (grade(parse(toRows(c, n)))) left--; else c[i] = old;
  }
  return toRows(c, n);
}

export function daily(key: string): string[] {
  let seed = 2166136261;
  for (const ch of key) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  const rand = rng(seed);
  for (;;) {
    const rows = generate(rand, { size: 7, walls: 11, mirrors: 2, keepClues: 5 });
    if (!rows) continue;
    const g = grade(parse(rows))!;
    if (g.hard >= 1 && g.hard <= 5) return rows;
  }
}

// --- Niveles infinitos: el número de nivel es la semilla, igual para todos ---

export const FIXED = 20; // los primeros 20 están en levels.ts
export function curve(n: number): GenOptions & { target: number } {
  const k = Math.max(0, n - FIXED);
  const target = Math.round(3 + 11 * (1 - Math.exp(-k / 70))); // de 3 a 14 descartes
  const [size, walls, mirrors] = k < 20 ? [7, 11, 2] : k < 60 ? [8, 14, 2] : [9, 18, 3];
  return { size, walls, mirrors, keepClues: 0, target };
}
export function endless(n: number): string[] {
  const o = curve(n), rand = rng(Math.imul(n + 1, 2654435761));
  let best: string[] = [], gap = Infinity;
  for (let valid = 0; valid < 150;) { // tope fijo de candidatos: mismo resultado en cualquier equipo
    const rows = generate(rand, o);
    if (!rows) continue;
    valid++;
    const d = grade(parse(rows))!.hard - o.target;
    if (d === 0 || d === 1) return rows;
    if (Math.abs(d) < gap) { gap = Math.abs(d); best = rows; }
  }
  return best;
}
