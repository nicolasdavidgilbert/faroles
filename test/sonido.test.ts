import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS } from '../src/art.ts';
import { BEDS, VOICES, pitch } from '../src/sonido.ts';

test('cada barrio tiene un ambiente y un timbre propios', () => {
  const ids = WORLDS.map(w => w.id).sort();
  assert.deepEqual(Object.keys(BEDS).sort(), ids); assert.deepEqual(Object.keys(VOICES).sort(), ids);
  assert.equal(new Set(Object.values(VOICES).map(v => JSON.stringify(v))).size, ids.length);
  assert.equal(new Set(Object.values(BEDS).map(b => String(b.play))).size, ids.length);
});
test('las notas suben siempre y quedan en un registro audible', () => {
  for (const v of Object.values(VOICES)) {
    const f = Array.from({ length: 11 }, (_, n) => pitch(v, n));
    f.slice(1).forEach((x, i) => assert.ok(x > f[i])); assert.ok(f[0] > 150 && f[10] < 2000); assert.equal(pitch(v, 30), f[10]);
  }
});
