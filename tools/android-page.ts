export type Release = { version: string; date: string; notes: string[]; url: string; size: number; sha256: string };
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const mb = (n: number) => (n / 1e6).toFixed(1).replace('.', ',') + ' MB';
const day = (d: string) => new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(new Date(d));

export function androidPage(html: string, list: Release[]): string {
  const [last] = list;
  const latest = last
    ? `<section class="latest"><a class="big" href="${esc(last.url)}">Descargar la versión ${esc(last.version)}</a><p>${mb(last.size)}, publicada el ${day(last.date)}. Necesita Android 8 o posterior.</p></section>`
    : '<section class="latest"><p>La primera versión se está preparando. Mientras tanto, puedes <a href="/jugar">jugar en el navegador</a>.</p></section>';
  const history = list.map(r => `<article class="version"><header><h3>Versión ${esc(r.version)}</h3><span class="meta">${day(r.date)}</span></header>
      <ul class="notes">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
      <a href="${esc(r.url)}">Descargar APK de la ${esc(r.version)} (${mb(r.size)})</a>
      <details><summary>Comprobar el archivo</summary><p>SHA-256: <code>${esc(r.sha256)}</code></p></details></article>`).join('\n');
  return html.replace('<!--LATEST-->', () => latest).replace('<!--HISTORY-->', () => history || '<p>Todavía no hay versiones publicadas.</p>');
}
