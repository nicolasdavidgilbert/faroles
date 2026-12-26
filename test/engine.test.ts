import test from 'node:test';
import assert from 'node:assert/strict';
import { daily, grade, hint, parse, solutions, status } from '../src/engine.ts';
import { LEVELS } from '../src/levels.ts';

test('la luz se detiene en las casas', () => {
  const p = parse(['..#.', '....', '....', '....']);
  assert.ok(p.see[0].has(1));
  assert.ok(!p.see[0].has(3));
});

test('los espejos desvían la luz y la visión es recíproca', () => {
  const p = parse(['..\\', '...', '...']);
  assert.ok(p.see[0].has(5) && p.see[0].has(8));
  for (const rows of LEVELS) {
    const q = parse(rows);
    for (const i of q.streets) for (const j of q.see[i].keys()) assert.ok(q.see[j].has(i));
  }
});

// Comprobación independiente del solver: fuerza bruta con las reglas de status().
test('el solver coincide con fuerza bruta en los niveles pequeños', () => {
  for (const rows of LEVELS.filter(r => r.length === 4)) {
    const p = parse(rows), found: number[][] = [];
    for (let m = 0; m < 1 << p.streets.length; m++) {
      const s = new Int8Array(p.cells.length);
      p.streets.forEach((c, k) => { if (m >> k & 1) s[c] = 1; });
      if (status(p, s).won) found.push(p.streets.filter(c => s[c] === 1));
    }
    assert.deepEqual(found, solutions(p, 5));
  }
});

test('hay 20 niveles, todos con solución única y sin adivinar', () => {
  assert.equal(LEVELS.length, 20);
  LEVELS.forEach((rows, n) => {
    const p = parse(rows), sol = solutions(p, 2);
    assert.equal(sol.length, 1, `nivel ${n + 1}`);
    assert.ok(grade(p), `nivel ${n + 1}`);
    assert.equal(p.selfSee, false);
    const s = new Int8Array(p.cells.length);
    sol[0].forEach(i => { s[i] = 1; });
    assert.ok(status(p, s).won);
  });
});

test('las pistas completan cualquier nivel, incluso con errores', () => {
  for (const rows of LEVELS) {
    const p = parse(rows), s = new Int8Array(p.cells.length);
    s[p.streets[0]] = 1; s[p.streets[1]] = 2;
    for (let k = 0; k < 60 && !status(p, s).won; k++) {
      const h = hint(p, s)!;
      s[h.cell] = h.kind === 'wrong' ? 0 : 1;
    }
    assert.ok(status(p, s).won);
  }
});

test('el reto diario es determinista, único y rápido', () => {
  let worst = 0;
  for (let d = 0; d < 120; d++) {
    const key = new Date(Date.UTC(2026, 11, 26 + d)).toISOString().slice(0, 10);
    const t = performance.now(), rows = daily(key);
    worst = Math.max(worst, performance.now() - t);
    assert.equal(solutions(parse(rows), 2).length, 1);
    if (d < 5) assert.deepEqual(daily(key), rows);
  }
  console.log('generación diaria más lenta (ms):', Math.round(worst));
  assert.ok(worst < 2000);
});
