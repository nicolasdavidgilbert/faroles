// Servidor de desarrollo: recompila al guardar en src/ y recarga el navegador.
// Solo escucha en este equipo. --lan lo abre a la red local; --host=IP añade una sola dirección (p. ej. la de Tailscale).
import { spawnSync } from 'node:child_process';
import { readFileSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { POST } from '../api/runs.ts';

const path = (f: string) => fileURLToPath(new URL('../' + f, import.meta.url));
const port = Number(process.env.PORT || 5173), extra = process.argv.find(a => a.startsWith('--host='))?.slice(7);
const hosts = process.argv.includes('--lan') ? ['0.0.0.0'] : ['127.0.0.1', ...(extra ? [extra] : [])];
const clients = new Set<ServerResponse>();
const build = () => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path('tools/build.ts')], { stdio: 'inherit' }).status === 0;
const reload = '<script>new EventSource("/__reload").onmessage=()=>location.reload()</script>';

if (!build()) process.exit(1);
let timer: ReturnType<typeof setTimeout>;
watch(path('src'), () => {
  clearTimeout(timer);
  timer = setTimeout(() => { if (build()) clients.forEach(c => c.write('data: 1\n\n')); }, 80);
});
const handler = (req: IncomingMessage, res: ServerResponse) => {
  if (req.url === '/__reload') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write(':ok\n\n'); clients.add(res); req.on('close', () => clients.delete(res));
  } else if (req.url === '/api/runs' && req.method === 'POST') { // sin DATABASE_URL responde 503 y el juego guarda en cola
    let body = ''; req.setEncoding('utf8'); req.on('data', d => { if (body.length < 30_000) body += d; });
    req.on('end', async () => { const r = await POST(new Request('http://local/api/runs', { method: 'POST', body })); res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(await r.text()); });
  } else {
    const url = new URL(req.url ?? '/', 'http://local'), page = ({ '/': 'index', '/jugar': 'jugar', '/android': 'android' } as Record<string, string>)[url.pathname];
    if (url.pathname === '/' && url.searchParams.has('de')) { res.writeHead(307, { Location: '/jugar' + url.search }); res.end(); }
    else if (page) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(readFileSync(path(`dist/${page}.html`), 'utf8').replace('</body>', () => reload + '</body>'));
    } else if (url.pathname === '/avisos.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(readFileSync(path('dist/avisos.json')));
    } else if (url.pathname === '/icono.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); res.end(readFileSync(path('public/icono.svg'))); }
    else { res.writeHead(404); res.end(); }
  }
};
for (const host of hosts) createServer(handler).listen(port, host, () => console.log(`Faroles en http://${host}:${port}`));
