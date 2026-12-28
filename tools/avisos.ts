// avisos.json: lo lee el juego al abrirse. La versión sale de releases.json; el mensaje, de src/aviso.json.
const SITE = 'https://faroles.nicogilbert.es/';
type Notice = { id: string; texto: string; boton: string; enlace: string; hasta: string };
export function noticesFile(releases: { version: string }[], a: Notice): string {
  const stop = (why: string): never => { throw Error('src/aviso.json: ' + why); };
  if (a.id || a.texto) {
    if (!/^[\w-]{1,40}$/.test(a.id)) stop('«id» debe tener letras, números o guiones, y ser distinto en cada mensaje.');
    if (!a.texto || a.texto.length > 200) stop('«texto» debe tener entre 1 y 200 caracteres.');
    if (a.enlace && !a.enlace.startsWith(SITE)) stop(`«enlace» debe empezar por ${SITE}`);
    if (a.boton.length > 24) stop('«boton» admite 24 caracteres.');
    if (a.hasta && !/^\d{4}-\d{2}-\d{2}$/.test(a.hasta)) stop('«hasta» debe ser una fecha como 2027-01-31.');
  }
  return JSON.stringify({ version: releases[0]?.version ?? '', descarga: SITE + 'android', aviso: a.id ? a : null });
}

export function usePush(html: string, on: boolean): string {
  if (html.split('PUSH = false;').length !== 2) throw Error('src/avisos.ts no lleva la push apagada de serie.');
  return on ? html.replace('PUSH = false;', 'PUSH = true;') : html;
}
