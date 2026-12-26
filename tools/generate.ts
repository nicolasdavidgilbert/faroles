import { writeFileSync } from 'node:fs';
import { generate, grade, parse, rng } from '../src/engine.ts';

// [cantidad, tamaño, casas, espejos, números mínimos, dificultad mínima, máxima]
const blocks: number[][] = [
  [2, 4, 5, 0, 4, 0, 0],
  [3, 5, 7, 0, 5, 0, 0],
  [4, 6, 9, 0, 5, 0, 1],
  [3, 7, 12, 0, 5, 1, 3],
  [2, 5, 6, 1, 5, 0, 0],
  [3, 6, 8, 2, 5, 0, 2],
  [3, 7, 11, 3, 5, 2, 6],
];
const rand = rng(20261226), levels: string[][] = [], seen = new Set<string>();
for (const [count, size, walls, mirrors, keepClues, min, max] of blocks) {
  const pool: { rows: string[]; score: number }[] = [];
  while (pool.length < count * 6) {
    const rows = generate(rand, { size, walls, mirrors, keepClues });
    if (!rows || seen.has(rows.join())) continue;
    const g = grade(parse(rows))!;
    if (g.hard < min || g.hard > max) continue;
    seen.add(rows.join()); pool.push({ rows, score: g.score });
  }
  pool.sort((a, b) => a.score - b.score);
  for (let i = 0; i < count; i++) levels.push(pool[Math.floor((i + 0.5) * pool.length / count)].rows);
}
writeFileSync(new URL('../src/levels.ts', import.meta.url),
  '// Generado por tools/generate.ts. No editar a mano.\nexport const LEVELS: string[][] = ' + JSON.stringify(levels, null, 1) + ';\n');
levels.forEach((r, i) => console.log(i + 1, r.length, JSON.stringify(grade(parse(r)))));
