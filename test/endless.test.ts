import test from 'node:test';
import assert from 'node:assert/strict';
import { curve, endless, FIXED, grade, parse, solutions } from '../src/engine.ts';
import { LEVELS } from '../src/levels.ts';

test('la curva nunca baja', () => {
  assert.equal(FIXED, LEVELS.length);
  for (let n = FIXED; n < 3000; n++) {
    assert.ok(curve(n + 1).target >= curve(n).target);
    assert.ok(curve(n + 1).size >= curve(n).size);
  }
});
for (const n of [20, 39, 40, 79, 80, 150, 1000, 123456]) test(`nivel ${n + 1}: válido, único y repetible`, () => {
  const rows = endless(n), p = parse(rows);
  assert.equal(solutions(p, 2).length, 1);
  assert.ok(Math.abs(grade(p)!.hard - curve(n).target) <= 2);
  assert.deepEqual(endless(n), rows);
});
