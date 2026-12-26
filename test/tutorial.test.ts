import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, solutions, status } from '../src/engine.ts';
import { MIRROR, TUTORIAL } from '../src/tutorial.ts';

test('cada lección tiene solución y sus pasos llevan a ella', () => {
  for (const l of [...TUTORIAL, ...MIRROR]) {
    const p = parse(l.rows), sol = solutions(p, 50);
    assert.ok(sol.length > 0, l.rows.join('/'));
    const s = new Int8Array(p.cells.length);
    const needs = l.steps.filter(q => q.need);
    for (const q of needs) for (const [i, v] of Object.entries(q.need!)) { assert.equal(p.cells[+i], '.'); s[+i] = v; }
    if (needs.length === l.steps.length) assert.ok(status(p, s).won, 'los pasos guiados deben ganar');
    else assert.ok(sol.some(x => p.streets.every(i => s[i] !== 2 || !x.includes(i))), 'las marcas no pueden impedir ganar');
  }
});
test('la lección de conflicto empieza mal a propósito', () => {
  const l = TUTORIAL.find(x => x.lamps)!, p = parse(l.rows), s = new Int8Array(p.cells.length);
  l.lamps!.forEach(i => { s[i] = 1; });
  assert.ok(status(p, s).conflicts.size > 0);
});
