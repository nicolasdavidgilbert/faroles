// Vercel compila api/ con el TypeScript que haya en node_modules y con tsconfig.json.
// Un cambio ahí ya dejó la API caída una vez: aquí se compila igual y se ejecuta el resultado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

test('la API compilada como en Vercel arranca y guarda todas las filas', async () => {
  const ts = createRequire(import.meta.url)('typescript');
  const root = new URL('../', import.meta.url);
  const { options, errors } = ts.convertCompilerOptionsFromJson(JSON.parse(readFileSync(new URL('tsconfig.json', root), 'utf8')).compilerOptions, root.pathname);
  assert.deepEqual(errors, [], 'tsconfig.json tiene opciones que este TypeScript no admite');
  const js = ts.transpileModule(readFileSync(new URL('api/runs.ts', root), 'utf8'), { compilerOptions: options }).outputText;
  const api = await import('data:text/javascript,' + encodeURIComponent(js));
  const runs = Array.from({ length: 50 }, () => ({ id: crypto.randomUUID(), level: '20', start: '2026-12-28T10:00:00.000Z', seconds: 9, taps: 3, undos: 0, hints: 0, conflicts: 0, resets: 0, won: true }));
  let rows = 0;
  const res = await api.handle(new Request('https://x/api/runs', { method: 'POST', body: JSON.stringify({ player: crypto.randomUUID(), version: '0.5.0a', runs }) }),
    async (_: string, p: string[]) => { rows = JSON.parse(p[0]).length; });
  assert.equal(res.status, 200);
  assert.equal(rows, 50);
  // Repasar «Cómo se juega» registra T8; una partida inválida no debe tirar las demás.
  runs[0].level = 'T8'; runs[1].level = 'nivel raro';
  const mixed = await api.handle(new Request('https://x/api/runs', { method: 'POST', body: JSON.stringify({ player: crypto.randomUUID(), version: '0.5.0a', runs }) }),
    async (_: string, p: string[]) => { rows = JSON.parse(p[0]).length; });
  assert.equal(mixed.status, 200);
  assert.equal(rows, 49);
});
