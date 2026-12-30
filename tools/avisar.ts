// Notificación push de versión nueva para quien tiene «Novedades» activado.
// La lanza npm run release al terminar. A mano: npm run avisar (envía) o npm run avisar -- --probar (Google la valida sin enviarla).
import { createSign } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';

type Account = { project_id: string; client_email: string; private_key: string };
export const CUENTA = homedir() + '/.config/faroles-push/cuenta.json'; // fuera del repo, solo lectura para su dueño
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

export function versionMessage(version: string, notes: string[]) {
  const what = (notes[0] ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
  return {
    topic: 'novedades',
    notification: { title: `Nueva versión de Faroles: ${version}`, body: `${what} Toca para actualizar.`.trim() },
    // Con la misma etiqueta, un aviso nuevo sustituye al anterior; a los 3 días deja de intentarse.
    android: { ttl: '259200s', collapse_key: 'version', notification: { channel_id: 'novedades', tag: 'version' } },
  };
}
export function signedClaim(a: Account, now = Math.floor(Date.now() / 1000)): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: TOKEN_URL, iat: now, exp: now + 600 });
  return head + '.' + createSign('RSA-SHA256').update(head).sign(a.private_key, 'base64url');
}
export async function send(a: Account, message: object, onlyCheck: boolean, get: typeof fetch = fetch): Promise<void> {
  const t = await get(TOKEN_URL, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedClaim(a) }) });
  if (!t.ok) throw Error(`Google no acepta la cuenta (${t.status}).`);
  const { access_token } = await t.json() as { access_token: string };
  const r = await get(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, { method: 'POST',
    headers: { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ validate_only: onlyCheck, message }) });
  if (!r.ok) throw Error(`Firebase rechaza el envío (${r.status} ${((await r.json().catch(() => ({}))) as any).error?.status ?? ''}).`);
}
/** Nunca interrumpe una publicación: devuelve qué ha pasado. */
export async function announce(version: string, notes: string[], onlyCheck = false, file = CUENTA, get: typeof fetch = fetch): Promise<{ ok: boolean; text: string }> {
  if (!existsSync(file)) return { ok: false, text: `Aviso NO enviado: falta ${file}` };
  if (statSync(file).mode & 0o077) return { ok: false, text: `Aviso NO enviado: otros usuarios pueden leer la clave. Ejecuta: chmod 600 ${file}` };
  const m = versionMessage(version, notes);
  try {
    let a: Account;
    try { a = JSON.parse(readFileSync(file, 'utf8')); } catch { throw Error('el archivo de la cuenta no es válido'); } // sin citar su contenido
    await send(a, m, onlyCheck, get);
    return { ok: true, text: `${onlyCheck ? 'Prueba correcta, no se ha enviado nada' : 'Aviso enviado'}: «${m.notification.title}» · ${m.notification.body}` };
  } catch (e) { return { ok: false, text: `Aviso NO enviado: ${(e as Error).message}` }; }
}

if (import.meta.main) {
  const [last] = JSON.parse(readFileSync(new URL('../releases.json', import.meta.url), 'utf8')); // solo se anuncia lo ya publicado
  const r = await announce(last.version, last.notes, process.argv.includes('--probar'));
  console.log(r.text); process.exitCode = r.ok ? 0 : 1;
}
