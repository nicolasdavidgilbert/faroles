import test from 'node:test';
import assert from 'node:assert/strict';
import { areasToGift, CLEAN, countLights, lightsFromRuns, lightsOf, missing, SOLO, streakGift } from '../src/premios.ts';

const run = (level: string, hints: number, conflicts: number, won = true) => ({ level, hints, conflicts, won });
test('cada farol pequeño depende solo de lo suyo', () => {
  assert.equal(lightsOf({ hints: 0, conflicts: 0 }), SOLO | CLEAN); assert.equal(lightsOf({ hints: 2, conflicts: 0 }), CLEAN);
  assert.equal(lightsOf({ hints: 0, conflicts: 1 }), SOLO); assert.equal(lightsOf({ hints: 1, conflicts: 1 }), 0);
  assert.deepEqual([0, SOLO, CLEAN, SOLO | CLEAN].map(countLights), [1, 2, 2, 3]);
});
test('las partidas antiguas suman, y solo cuentan las ganadas de niveles normales', () => {
  const got = lightsFromRuns([run('1', 1, 0), run('1', 0, 3), run('2', 1, 1), run('3', 0, 0, false), run('T1', 0, 0), run('espejo', 0, 0), run('2026-12-30', 0, 0)]);
  assert.deepEqual(got, { 0: SOLO | CLEAN, 1: 0 });
  assert.deepEqual(lightsFromRuns([{ level: '5', won: true } as any]), { 4: SOLO | CLEAN }); // guardados muy viejos, sin esos campos
});
test('un barrio completo da su pista una sola vez, aunque se acabe en desorden', () => {
  const full = Array.from({ length: 20 }, (_, i) => 19 - i);
  assert.deepEqual(areasToGift(full, [], 20), [0]); assert.deepEqual(areasToGift(full, [0], 20), []);
  assert.deepEqual(areasToGift(full.slice(1), [], 20), []); assert.deepEqual(areasToGift([...full.slice(1), 5], [], 20), []); // repetidos no cuentan
  assert.deepEqual(areasToGift([...full, ...full.map(i => i + 40)], [0], 20), [2]);
});
test('la racha regala cada siete días y el texto dice qué falta', () => {
  assert.deepEqual([0, 1, 6, 7, 8, 14].map(streakGift), [false, false, false, true, false, true]);
  assert.match(missing(0), /los que faltan.*sin pistas y sin que/); assert.match(missing(SOLO), /el que falta.*alumbren/); assert.match(missing(SOLO | CLEAN), /los tres/);
});
