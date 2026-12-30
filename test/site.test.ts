import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { androidPage } from '../tools/android-page.ts';

const at = (f: string) => new URL('../' + f, import.meta.url);
execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'tools/build.ts'], { cwd: at('.') });

test('la app solo lleva el juego: ni landing ni descargas, y un único enlace para actualizarse', () => {
  assert.deepEqual(readdirSync(at('dist-app/')), ['index.html']);
  const app = readFileSync(at('dist-app/index.html'), 'utf8');
  assert.ok(app.includes('id="board"'));
  const link = "'https://faroles.nicogilbert.es/android'";
  assert.equal(app.split(link).length, 2, 'solo el botón de actualizar, que abre el navegador');
  assert.ok(!/href="\/|\/android|landing|releases/i.test(app.replace(link, '')));
  assert.equal(JSON.parse(readFileSync(at('capacitor.config.json'), 'utf8')).webDir, 'dist-app');
  const manifest = readFileSync(at('android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.ok(manifest.includes('android:path="/jugar"'), 'la app solo captura /jugar');
});
test('la web tiene landing, juego y descargas', () => {
  for (const [f, s] of [['index', 'id="demo"'], ['jugar', 'id="board"'], ['android', 'Todas las versiones']]) assert.ok(readFileSync(at(`dist/${f}.html`), 'utf8').includes(s));
});
test('la página de descargas ordena y escapa las notas', () => {
  const r = (version: string, notes: string[]) => ({ version, date: '2026-12-26T18:00:00Z', notes, url: `https://x/${version}.apk`, size: 4_500_000, sha256: 'ab' });
  const html = androidPage('<!--LATEST-->|<!--HISTORY-->', [r('2.0.0', ['<img onerror=1>']), r('1.0.0', ['Inicio'])]);
  assert.ok(html.split('|')[0].includes('2.0.0.apk') && html.includes('1.0.0.apk') && html.includes('4,5 MB'));
  assert.ok(!html.includes('<img'));
  assert.ok(androidPage('<!--LATEST-->', []).includes('/jugar'));
});
