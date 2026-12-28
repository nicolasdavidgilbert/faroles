import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, mapNode } from '../src/mapa.ts';

test('los niveles caben en el mapa y no se pisan', () => {
  for (const area of [0, 1]) {
    const n = Array.from({ length: 20 }, (_, k) => mapNode(area, k));
    for (const [x, y] of n) assert.ok(x >= 40 && x <= MAP.W - 40 && y >= 40 && y <= MAP.H - 120);
    n.forEach((a, i) => n.slice(i + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 76)));
  }
});
test('el camino enlaza cada barrio con el siguiente, también en la segunda vuelta', () => {
  for (let a = 0; a < 20; a++) assert.equal(mapNode(a, 19)[0], mapNode(a + 1, 0)[0]);
});
