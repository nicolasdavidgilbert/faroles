// Genera dos salidas: dist/ (web completa) y dist-app/ (solo el juego, para la app Android).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { androidPage } from './android-page.ts';
import { noticesFile, usePush } from './avisos.ts';

const root = new URL('../', import.meta.url);
const read = (f: string) => readFileSync(new URL('src/' + f, root), 'utf8');
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const js = (f: string) => stripTypeScriptTypes(read(f)).replace(/^import .*$/gm, '').replace(/^export /gm, '');
const names = [...read('engine.ts').matchAll(/^export (?:function|const) (\w+)/gm)].map(m => m[1]).join(', ');
const engine = `const Engine = (() => {${js('engine.ts')}\nreturn { ${names} };\n})();`;

const game = read('game.html').replace('/*CSS*/', () => read('style.css')).replace('/*ENGINE*/', () => engine) // aparte: también lo carga el worker
  .replace('/*JS*/', () => (`const { ${names} } = Engine;\n` + ['levels.ts', 'tutorial.ts', 'art.ts', 'premios.ts', 'mapa.ts', 'sonido.ts', 'ads.ts', 'avisos.ts', 'game.ts'].map(js).join('')).replaceAll('__VERSION__', version));
const releases = JSON.parse(readFileSync(new URL('releases.json', root), 'utf8'));
const push = existsSync(new URL('android/app/google-services.json', root)); // clave pública de Firebase, solo en este equipo
const landing = read('landing.html').replace('/*CSS*/', () => read('site.css')).replace('/*JS*/', () => ['engine.ts', 'art.ts', 'landing.ts'].map(js).join(''));
const android = androidPage(read('android.html').replace('/*CSS*/', () => read('site.css')), releases);

for (const [dir, files] of Object.entries({
  dist: { 'index.html': landing, 'jugar.html': game, 'android.html': android, 'avisos.json': noticesFile(releases, JSON.parse(read('aviso.json'))) },
  'dist-app': { 'index.html': usePush(game, push).replace(/<!--WEB-->[\s\S]*?<!--\/WEB-->/g, '') },
})) {
  const out = new URL(dir + '/', root);
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  for (const [f, html] of Object.entries(files)) writeFileSync(new URL(f, out), html as string);
}
cpSync(new URL('public/', root), new URL('dist/', root), { recursive: true });
console.log(`Faroles ${version}: dist/ y dist-app/ listos, push ${push ? 'activada' : 'sin configurar'}`);
