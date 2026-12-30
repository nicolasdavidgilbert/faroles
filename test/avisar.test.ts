import test from 'node:test';
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { announce, signedClaim, versionMessage } from '../tools/avisar.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }); // de usar y tirar
const cuenta = { project_id: 'p', client_email: 'a@p', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string };
const file = mkdtempSync(tmpdir() + '/faroles-') + '/cuenta.json';
writeFileSync(file, JSON.stringify(cuenta), { mode: 0o600 });
const google = (status = 200) => {
  const calls: { url: string; init: any }[] = [];
  const get = (async (url: string, init: any) => { calls.push({ url, init }); return url.includes('oauth2') ? Response.json({ access_token: 'T' }) : Response.json(status === 200 ? { name: 'x' } : { error: { status: 'PERMISSION_DENIED' } }, { status }); }) as unknown as typeof fetch;
  return { calls, get };
};

test('el aviso va al canal y resume la primera novedad', () => {
  const m = versionMessage('1.2.3', ['Portada nueva.', 'Otra cosa.']);
  assert.equal(m.topic, 'novedades'); assert.match(m.notification.title, /1\.2\.3/); assert.equal(m.notification.body, 'Portada nueva. Toca para actualizar.');
  assert.equal(versionMessage('1.0.0', []).notification.body, 'Toca para actualizar.');
});
test('la firma es válida y caduca pronto', () => {
  const [h, b, s] = signedClaim(cuenta, 1000).split('.'), claim = JSON.parse(Buffer.from(b, 'base64url').toString());
  assert.ok(createVerify('RSA-SHA256').update(h + '.' + b).verify(publicKey, s, 'base64url')); assert.equal(claim.exp - claim.iat, 600);
});
test('envía una sola vez; --probar solo valida', async () => {
  for (const check of [false, true]) {
    const g = google(), r = await announce('1.2.3', ['Hola.'], check, file, g.get);
    assert.ok(r.ok); assert.equal(g.calls.length, 2); assert.equal(g.calls[1].url, 'https://fcm.googleapis.com/v1/projects/p/messages:send');
    assert.equal(JSON.parse(g.calls[1].init.body).validate_only, check);
  }
});
test('sin cuenta, con permisos abiertos o con rechazo no rompe ni enseña la clave', async () => {
  const g = google(403), no = await announce('1.0.0', [], false, file, g.get);
  assert.ok(!no.ok); assert.match(no.text, /403 PERMISSION_DENIED/); assert.ok(!no.text.includes('PRIVATE'));
  assert.ok(!(await announce('1.0.0', [], false, file + 'x', g.get)).ok);
  chmodSync(file, 0o644); const open = google(); assert.match((await announce('1.0.0', [], false, file, open.get)).text, /chmod 600/); assert.equal(open.calls.length, 0);
});
