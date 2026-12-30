// npm run release: compila el APK de la versión de package.json, lo publica en GitHub Releases
// y actualiza releases.json, de donde sale /android. Con --solo-lista solo regenera releases.json.
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { announce } from './avisar.ts';

const root = fileURLToPath(new URL('../', import.meta.url)), REPO = 'nicolasdavidgilbert/faroles';
const run = (cmd: string, args: string[], cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const get = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8' }).trim();
const stop = (why: string): never => { console.error(why); process.exit(1); };

function refresh() { // GitHub es la fuente; aquí solo se guarda una copia para generar la página
  const all = JSON.parse(get('gh', ['api', `repos/${REPO}/releases?per_page=100`])) as any[];
  const list = all.filter(r => !r.draft && !r.prerelease).flatMap(r => {
    const a = r.assets.find((x: any) => x.name.endsWith('.apk'));
    return a ? [{ version: r.tag_name.replace(/^v/, ''), date: r.published_at, notes: r.body.split('\n').map((l: string) => l.trim()).filter((l: string) => l.startsWith('- ')).map((l: string) => l.slice(2)),
      url: a.browser_download_url, size: a.size, sha256: String(a.digest ?? '').replace('sha256:', '') }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date));
  writeFileSync(root + 'releases.json', JSON.stringify(list, null, 2) + '\n');
  console.log('releases.json:', list.map(r => r.version).join(', ') || 'vacío');
}
if (process.argv.includes('--solo-lista')) { refresh(); process.exit(0); }

const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8')), tag = 'v' + version;
const notes = readFileSync(root + 'CHANGELOG.md', 'utf8').split(/^## /m).find(s => s.startsWith(version + '\n'))?.split('\n').slice(1).join('\n').trim();
if (!notes) stop(`Falta la sección «## ${version}» en CHANGELOG.md.`);
if (get('git', ['status', '--porcelain'])) stop('Hay cambios sin guardar. Haz commit antes.');
if (get('git', ['branch', '--show-current']) !== 'main') stop('Publica desde main.');
if (get('git', ['ls-remote', '--tags', 'origin', tag])) stop(`La versión ${version} ya existe. Sube el número en package.json.`);
run('npm', ['test']);
const built = root + 'android/app/build/outputs/apk/release/app-release.apk';
rmSync(built, { force: true }); // que nunca se publique uno antiguo
run('npm', ['run', 'android']);
// Un APK con otra firma no se podría instalar encima del anterior.
const FIRMA = '1a690d28475cc96a1ae78b26841ef78713d85d1b4c7440079963cccd5e814e83';
const certs = get(homedir() + '/Android/Sdk/build-tools/36.1.0/apksigner', ['verify', '--print-certs', built]);
if (!certs.includes(FIRMA)) stop('El APK no lleva la firma definitiva de Faroles.');
const apk = `faroles-${version}.apk`;
copyFileSync(built, root + apk);
run('git', ['push', 'origin', 'main']);
run('gh', ['release', 'create', tag, apk, '--repo', REPO, '--target', get('git', ['rev-parse', 'HEAD']), '--title', `Faroles ${version}`, '--notes', notes!]);
refresh();
run('git', ['add', 'releases.json']);
run('git', ['commit', '-m', `Publica Faroles ${version} en /android\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`]);
run('git', ['push', 'origin', 'main']);

// La web puede publicarse bien y aun así fallar el guardado de partidas: se comprueba en producción.
const WEB = 'https://faroles.nicogilbert.es';
let saved = 0;
for (let i = 0; i < 45; i++) {
  await new Promise(r => setTimeout(r, 4000));
  try {
    if (!(await (await fetch(WEB + '/android')).text()).includes(apk)) continue;
    saved = (await fetch(WEB + '/api/runs', { method: 'POST', body: '{}' })).status; // 400: arranca y rechaza datos vacíos
    break;
  } catch { /* se reintenta */ }
}
if (saved !== 400) stop(`¡Atención! La versión está publicada, pero la API de partidas responde ${saved || 'nada'} en vez de 400.`);
console.log('La API de partidas responde bien.');

// Lo último: solo se avisa de una versión que ya se puede descargar. Si falla, la publicación sigue siendo válida.
const sent = await announce(version, notes!.split('\n').map(l => l.trim()).filter(l => l.startsWith('- ')).map(l => l.slice(2)));
console.log(sent.text);
if (!sent.ok) console.log('Cuando lo arregles: npm run avisar');
