import test from 'node:test';
import assert from 'node:assert/strict';
import { mix, skin, worldAt, worldName, WORLDS } from '../src/art.ts';

const lum = (h: string) => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('hay nueve barrios distintos y después vuelven numerados', () => {
  assert.equal(WORLDS.length, 9);
  for (const k of ['id', 'name', 'page', 'lit', 'accent'] as const) assert.equal(new Set(WORLDS.map(t => t[k])).size, 9, k);
  assert.equal(worldAt(0).id, 'clasico'); assert.equal(worldAt(9), WORLDS[0]);
  assert.equal(worldName(1), 'Invierno'); assert.equal(worldName(10), 'Invierno 2'); assert.equal(worldName(19), 'Invierno 3');
});
test('en todos se distingue la calle encendida de la apagada', () => {
  for (const t of WORLDS) { assert.ok(ratio(t.lit, t.tile) >= 2.5, `${t.name} ${ratio(t.lit, t.tile).toFixed(2)}`); assert.ok(ratio(t.tile, t.page) >= 1.25, `${t.name} calle/fondo ${ratio(t.tile, t.page).toFixed(2)}`); }
});
test('los textos se leen en todos los barrios', () => {
  for (const t of WORLDS) {
    const k = skin(t);
    for (const [n, a, b, min] of [['texto', '#f6ecd8', k.night, 7], ['texto en botón', '#f6ecd8', k.street, 7], ['suave', k.soft, k.night, 4.5], ['suave en botón', k.soft, k.street, 4.5], ['título', k.lamp, k.night, 4.5], ['botón principal', '#2b1c05', k.lamp, 4.5], ['nivel hecho', k.litink, k.litbg, 4.5], ['desactivado', k.dim, k.off, 3]] as [string, string, string, number][])
      assert.ok(ratio(a, b) >= min, `${t.name}, ${n}: ${ratio(a, b).toFixed(2)}`);
  }
});
test('la mezcla de colores es exacta en los extremos', () => { assert.equal(mix('#102030', '#ffffff', 0), '#102030'); assert.equal(mix('#102030', '#ffffff', 1), '#ffffff'); });
