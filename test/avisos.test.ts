import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { armNotices, newer, noticesAllowed, pendingUpdate, pickNews, planNotices, PUSH, setPush, TIENDA } from '../src/avisos.ts';
import { noticesFile, usePush } from '../tools/avisos.ts';

const file = (f: string) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const prefs = (x = {}) => ({ reto: false, hora: 19, barrio: false, push: false, ...x });
const SITE = 'https://faroles.nicogilbert.es/';
const o = (x = {}) => ({ version: '0.6.0', app: true, store: 'apk', seen: [] as string[], today: '2026-12-28', ...x });
const feed = (x = {}) => ({ version: '0.6.1', descarga: SITE + 'android', aviso: null, ...x });

test('compara versiones por números, no por letras', () => {
  assert.ok(newer('0.10.0', '0.9.9') && newer('1.0.0', '0.99.99'));
  for (const [a, b] of [['0.6.0', '0.6.0'], ['0.5.9', '0.6.0'], ['', '0.6.0'], ['x.1.2', '0.6.0'], ['1', '0.6.0']]) assert.ok(!newer(a, b), a);
});
test('avisa de una versión nueva solo en la app instalada por APK', () => {
  assert.equal(pickNews(feed(), o())!.link, SITE + 'android');
  assert.equal(pickNews(feed(), o({ app: false })), null);
  assert.equal(pickNews(feed(), o({ store: 'play' })), null, 'en Play no se puede ofrecer un APK');
  assert.equal(pickNews(feed({ version: '0.6.0' }), o()), null);
});
test('el botón de actualizar sigue disponible aunque se cierre el aviso, y solo lleva a nuestra web', () => {
  assert.deepEqual(pendingUpdate(feed(), o()), { version: '0.6.1', link: SITE + 'android' });
  for (const x of [{ app: false }, { store: 'play' }, { version: '0.6.1' }, { version: '0.7.0' }]) assert.equal(pendingUpdate(feed(), o(x)), null);
  for (const d of [null, 'x', {}, feed({ descarga: 'https://otra.es/' }), feed({ descarga: 7 }), feed({ version: 9 })]) assert.equal(pendingUpdate(d, o()), null);
});
test('«Ahora no» calla la versión hasta mañana', () => {
  const seen = [pickNews(feed(), o())!.id];
  assert.equal(pickNews(feed(), o({ seen })), null);
  assert.ok(pickNews(feed(), o({ seen, today: '2026-12-29' })));
});
test('el mensaje propio sale una vez, caduca y solo enlaza a nuestra web', () => {
  const aviso = { id: 'hola', texto: 'Hola', boton: 'Ver', enlace: SITE + 'jugar', hasta: '2026-12-31' }, web = o({ app: false });
  assert.deepEqual(pickNews(feed({ aviso }), web), { id: 'hola', text: 'Hola', button: 'Ver', link: SITE + 'jugar' });
  assert.equal(pickNews(feed({ aviso }), { ...web, seen: ['hola'] }), null);
  assert.equal(pickNews(feed({ aviso }), { ...web, today: '2027-01-01' }), null);
  for (const enlace of ['https://otra.es/', 'javascript:alert(1)', SITE.slice(0, -1) + '.malo.com/']) assert.equal(pickNews(feed({ aviso: { ...aviso, enlace } }), web)!.link, '');
});
test('un archivo raro se ignora', () => { for (const d of [null, undefined, 3, 'x', [], {}, { version: 7, aviso: 'x' }, { aviso: { id: 1, texto: {} } }]) assert.equal(pickNews(d, o()), null); });

const noon = new Date(2026, 11, 28, 12), late = new Date(2026, 11, 28, 20);
test('el reto se programa 7 días, sin repetir hoy si ya está hecho o pasó la hora', () => {
  assert.equal(planNotices(prefs({ reto: true }), noon, false).length, 7);
  for (const [now, done] of [[noon, true], [late, false]] as [Date, boolean][]) {
    const list = planNotices(prefs({ reto: true }), now, done);
    assert.equal(list.length, 6); assert.equal(list[0].schedule.at.getDate(), 29); assert.equal(list[0].schedule.at.getHours(), 19);
  }
  assert.equal(new Set(planNotices(prefs({ reto: true }), noon, false).map(n => n.id)).size, 7);
});
test('la hora se mantiene al cambiar al horario de verano', () => {
  for (const n of planNotices(prefs({ reto: true }), new Date(2027, 2, 25, 12), false)) assert.equal(n.schedule.at.getHours(), 19);
});
test('volver al barrio es uno solo y no se suma al reto diario', () => {
  const list = planNotices(prefs({ barrio: true }), noon, false);
  assert.equal(list.length, 1); assert.equal(list[0].schedule.at.getDate(), 31);
  assert.equal(planNotices(prefs({ barrio: true, reto: true }), noon, false).filter(n => n.id === 110).length, 0);
  assert.deepEqual(planNotices(prefs(), noon, false), []);
});
test('nunca pide alarmas exactas', () => assert.ok(planNotices(prefs({ reto: true }), noon, false).every(n => n.isExactNotification === false)));

function phone(display: string, answer = display, enabled = true) {
  const calls: string[] = [];
  return { calls, nativePromise: async (p: string, m: string) => { calls.push(p === 'LocalNotifications' ? m : p + '.' + m);
    return m === 'checkPermissions' ? { display } : m === 'requestPermissions' ? { display: answer } : m === 'areEnabled' ? { value: enabled } : {}; } };
}
test('sin permiso no programa ni lo vuelve a pedir', async () => {
  for (const p of [phone('denied'), phone('prompt'), phone('granted', 'granted', false)]) {
    await armNotices(p, prefs({ reto: true }), () => false);
    assert.ok(!p.calls.includes('schedule') && !p.calls.includes('requestPermissions'));
  }
});
test('con permiso borra lo anterior antes de programar', async () => {
  const p = phone('granted'); await armNotices(p, prefs({ reto: true }), () => false);
  assert.ok(p.calls.indexOf('cancel') < p.calls.indexOf('schedule')); assert.equal(p.calls.filter(c => c === 'createChannel').length, 3);
});
test('con todo apagado solo limpia', async () => { const p = phone('granted'); await armNotices(p, prefs(), () => false); assert.deepEqual(p.calls, ['cancel', 'removeDeliveredNotificationsById']); });
test('un fallo del móvil no rompe el juego ni los avisos siguientes', async () => {
  await armNotices({ nativePromise: () => Promise.reject(Error('x')) }, prefs({ reto: true }), () => false);
  const p = phone('granted'); await armNotices(p, prefs({ reto: true }), () => false); assert.ok(p.calls.includes('schedule'));
});
test('pide el permiso solo cuando se activa algo', async () => {
  const p = phone('prompt', 'granted'); assert.equal(await noticesAllowed(p), false); assert.ok(!p.calls.includes('requestPermissions'));
  assert.equal(await noticesAllowed(p, true), true); assert.equal(await noticesAllowed(phone('prompt', 'denied'), true), false);
});
test('sin Firebase la push nunca llega a llamarse', async () => {
  assert.equal(PUSH, false); assert.equal(TIENDA, 'apk');
  const p = phone('granted'); assert.equal(await setPush(p, true), false); assert.deepEqual(p.calls, []);
  assert.equal(await setPush(p, true, true), true); assert.equal(await setPush(p, false, true), false); assert.deepEqual(p.calls, ['PushNotifications.register', 'PushNotifications.unregister']);
  assert.throws(() => usePush('nada', true)); assert.equal(usePush('PUSH = false;', true), 'PUSH = true;');
});
test('avisos.json lleva la última versión y rechaza mensajes mal escritos', () => {
  const none = JSON.parse(file('src/aviso.json')), rel = [{ version: '9.9.9' }, { version: '1.0.0' }];
  assert.deepEqual(JSON.parse(noticesFile(rel, { ...none, id: '', texto: '' })), { version: '9.9.9', descarga: SITE + 'android', aviso: null });
  const ok = { id: 'a-1', texto: 'Hola', boton: '', enlace: '', hasta: '' }; assert.equal(JSON.parse(noticesFile(rel, ok)).aviso.id, 'a-1');
  for (const bad of [{ id: '' }, { id: 'a b' }, { texto: '' }, { texto: 'x'.repeat(201) }, { enlace: 'https://otra.es' }, { hasta: 'mañana' }]) assert.throws(() => noticesFile(rel, { ...ok, ...bad }));
});
test('la app puede leer avisos.json y Android no pide permisos de más', () => {
  const h = JSON.parse(file('vercel.json')).headers.find((x: any) => x.source === '/avisos.json').headers;
  assert.equal(h.find((x: any) => x.key === 'Access-Control-Allow-Origin').value, 'https://localhost');
  const m = file('android/app/src/main/AndroidManifest.xml');
  assert.match(m, /SCHEDULE_EXACT_ALARM" tools:node="remove"/); assert.match(m, /auto_init_enabled" android:value="false"/); assert.ok(!m.includes('USE_EXACT_ALARM'));
});
