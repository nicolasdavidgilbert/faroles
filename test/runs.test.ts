import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, handle, OPTIONS, POST } from '../api/runs.ts';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const run = (o = {}) => ({ id: id(1), level: 'T1', start: '2026-12-26T20:00:00.000Z', seconds: 5, taps: 3, undos: 0, hints: 0, conflicts: 0, resets: 0, won: true, ...o });
const body = (o = {}) => ({ player: id(9), tester: 'Ana', version: '0.2', runs: [run()], ...o });
const post = (b: unknown, headers = {}) => new Request('http://x/api/runs', { method: 'POST', headers, body: typeof b === 'string' ? b : JSON.stringify(b) });

test('acepta datos válidos y elimina ids repetidos', () => {
  assert.equal(clean(body({ runs: [run(), run({ taps: 9 })] }))!.length, 1);
  for (const level of ['T7', 'espejo', '1', '20', '123456', '2026-12-26']) assert.ok(clean(body({ runs: [run({ level })] })), level);
  assert.equal(clean(body({ tester: null }))![0].tester, null);
});
test('rechaza todo lo que no cuadra', () => {
  const bad = [null, 3, [], {}, body({ player: 'x' }), body({ tester: '<script>' }), body({ tester: 'a'.repeat(25) }), body({ version: '' }), body({ runs: [] }),
    body({ runs: Array(51).fill(run()) }), body({ runs: [null] }), ...[{ id: 'x' }, { level: "1'; drop" }, { level: 'T8' }, { won: 1 }, { seconds: -1 }, { taps: 1.5 }, { hints: '1' },
      { seconds: 1e9 }, { start: 'ayer' }, { start: '1999-01-01' }, { conflicts: undefined }].map(o => body({ runs: [run(o)] }))];
  bad.forEach((b, i) => assert.equal(clean(b), null, `caso ${i}`));
});
test('la API responde sin filtrar errores internos', async () => {
  const ok = async () => {}, boom = async () => { throw new Error('postgres://secreto'); };
  assert.equal((await handle(post(body()), ok)).status, 200);
  assert.equal((await handle(post('{'), ok)).status, 400);
  assert.equal((await handle(post('x'.repeat(30_000)), ok)).status, 413);
  assert.equal((await handle(post(body(), { 'sec-fetch-site': 'cross-site' }), ok)).status, 403);
  const logs: unknown[] = [], old = console.error; console.error = (...a) => logs.push(...a);
  const r = await handle(post(body()), boom); console.error = old;
  assert.equal(r.status, 503); assert.ok(!(await r.text() + logs.join()).includes('secreto'));
});
test('sin base de datos responde 503 para que el juego reintente', async () => {
  delete process.env.DATABASE_URL;
  assert.equal((await POST(post(body()))).status, 503);
});
test('CORS solo para la app Android', async () => {
  const ok = async () => {}, from = (origin: string) => ({ origin, 'sec-fetch-site': 'cross-site' });
  const app = await handle(post(body(), from('https://localhost')), ok);
  assert.equal(app.status, 200); assert.equal(app.headers.get('access-control-allow-origin'), 'https://localhost');
  assert.equal((await handle(post(body(), from('https://malo.example')), ok)).status, 403);
  const pre = (origin: string) => OPTIONS(new Request('http://x', { method: 'OPTIONS', headers: { origin } })).status;
  assert.equal(pre('https://localhost'), 204); assert.equal(pre('https://malo.example'), 403);
});
