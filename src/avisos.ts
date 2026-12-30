// Avisos. Tres vías: mensajes al abrir el juego (avisos.json), recordatorios del propio móvil y push de Firebase.
// Nunca se pide permiso sin que la persona active algo.
export const TIENDA = 'apk'; // 'play' en el paquete de Google Play, que se actualiza desde la tienda
export const PUSH = false; // tools/build.ts lo activa solo si existe google-services.json: sin él, registrarse cierra la app

export type NoticePrefs = { reto: boolean; hora: number; barrio: boolean; push: boolean };
export type News = { id: string; text: string; button: string; link: string };
type NoticeBridge = { nativePromise(plugin: string, method: string, o?: object): Promise<any> };
const SITE = 'https://faroles.nicogilbert.es/';

export function newer(a: string, b: string): boolean {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  if ([...x, ...y].some(n => !Number.isInteger(n)) || x.length !== 3 || y.length !== 3) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

type Install = { version: string; app: boolean; store: string };
const siteLink = (v: unknown) => typeof v === 'string' && v.length <= 200 && v.startsWith(SITE) ? v : '';
/** Versión publicada que esta app aún no tiene, con la página de descarga. */
export function pendingUpdate(data: any, o: Install): { version: string; link: string } | null {
  const v = data?.version, link = siteLink(data?.descarga);
  return o.app && o.store === 'apk' && typeof v === 'string' && v.length <= 12 && newer(v, o.version) && link ? { version: v, link } : null;
}

// Qué mostrar al abrir. El archivo viene de la red: lo que no cuadra se ignora.
export function pickNews(data: any, o: Install & { seen: string[]; today: string }): News | null {
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max ? v : '';
  const up = pendingUpdate(data, o);
  if (up) {
    const id = `v${up.version}@${o.today}`; // «Ahora no» lo calla solo hasta mañana
    if (!o.seen.includes(id)) return { id, text: `Hay una versión nueva de Faroles: ${up.version}. Instálala encima, sin borrar esta.`, button: 'Actualizar', link: up.link };
  }
  const a = data?.aviso, id = str(a?.id, 40), text = str(a?.texto, 200), until = str(a?.hasta, 10);
  if (!id || !text || o.seen.includes(id) || (until && until < o.today)) return null;
  return { id, text, button: siteLink(a.enlace) ? str(a.boton, 24) || 'Ver' : '', link: siteLink(a.enlace) };
}

const DAILY = [101, 102, 103, 104, 105, 106, 107], BACK = 110;
const LINES = ['Un barrio nuevo te espera a oscuras.', 'Hoy hay un barrio distinto por encender.', 'El reto de hoy ya está listo.'];
// Solo 7 días por delante: se renuevan al abrir el juego, y si alguien lo deja, los avisos paran solos.
export function planNotices(p: NoticePrefs, now: Date, doneToday: boolean) {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0, 0);
  const one = (id: number, title: string, body: string, when: Date, channelId: string, go: string) =>
    ({ id, title, body, channelId, extra: { go }, isExactNotification: false, schedule: { at: when, allowWhileIdle: true } });
  if (p.reto) return DAILY.map((id, i) => one(id, 'Reto de hoy', LINES[(now.getDate() + i) % LINES.length], at(i, p.hora), 'reto', 'reto'))
    .filter((n, i) => n.schedule.at > now && !(i === 0 && doneToday));
  return p.barrio ? [one(BACK, 'Tu barrio sigue a oscuras', 'Quedan casas por encender. ¿Seguimos?', at(3, p.hora), 'barrio', '')] : [];
}

const CHANNELS = [
  { id: 'reto', name: 'Reto diario', description: 'Un recordatorio al día' },
  { id: 'barrio', name: 'Volver al barrio', description: 'Si pasas tres días sin jugar' },
  { id: 'novedades', name: 'Novedades', description: 'Versiones nuevas y mensajes del juego' },
];
const local = (app: NoticeBridge, method: string, o: object = {}) => app.nativePromise('LocalNotifications', method, o);
export async function noticesAllowed(app: NoticeBridge, ask = false): Promise<boolean> {
  try {
    let r = await local(app, 'checkPermissions');
    if (ask && r.display !== 'granted') r = await local(app, 'requestPermissions');
    return r.display === 'granted' && (await local(app, 'areEnabled')).value === true;
  } catch { return false; }
}

// En fila: dos cambios seguidos no deben mezclar el borrado de uno con lo programado por el otro.
let line: Promise<unknown> = Promise.resolve();
export function armNotices(app: NoticeBridge, p: NoticePrefs, doneToday: () => boolean): Promise<void> {
  const go = async () => {
    const ids = [...DAILY, BACK];
    await local(app, 'cancel', { notifications: ids.map(id => ({ id })) });
    await local(app, 'removeDeliveredNotificationsById', { ids });
    if (!(p.reto || p.barrio || p.push) || !await noticesAllowed(app)) return; // programar sin permiso volvería a pedirlo
    for (const c of CHANNELS) await local(app, 'createChannel', { ...c, importance: 3 });
    const notifications = planNotices(p, new Date(), doneToday());
    if (notifications.length) await local(app, 'schedule', { notifications });
  };
  const run = line.then(go).catch(() => { /* sin avisos se puede jugar igual */ });
  line = run; return run;
}
export async function setPush(app: NoticeBridge, on: boolean, ready: boolean = PUSH): Promise<boolean> {
  if (!ready) return false;
  try { await app.nativePromise('PushNotifications', on ? 'register' : 'unregister'); return on; } catch { return false; }
}
