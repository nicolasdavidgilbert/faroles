import test from 'node:test';
import assert from 'node:assert/strict';
import { moodOf } from '../src/art.ts';

test('la cara nunca contradice al número', () => {
  for (const lit of [true, false]) { assert.equal(moodOf('ok', lit), 'happy'); assert.equal(moodOf('over', lit), 'shock'); assert.notEqual(moodOf('under', lit), 'happy'); }
  assert.equal(moodOf('under', false), 'scared'); assert.equal(moodOf('under', true), 'sad');
});
test('una casa sin número solo pide luz', () => { assert.equal(moodOf('', true), 'happy'); assert.equal(moodOf('', false), 'scared'); });
