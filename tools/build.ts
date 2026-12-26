// Une todo en un solo HTML sin dependencias externas.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const read = (f: string) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const js = (f: string) => stripTypeScriptTypes(read(f)).replace(/^import .*$/gm, '').replace(/^export /gm, '');
const names = [...read('engine.ts').matchAll(/^export (?:function|const) (\w+)/gm)].map(m => m[1]).join(', ');
const html = read('index.html').replace('/*CSS*/', () => read('style.css')).replace('/*ENGINE*/', () => `const Engine = (() => {${js('engine.ts')}\nreturn { ${names} };\n})();`) // aparte: también lo carga el worker
  .replace('/*JS*/', () => `const { ${names} } = Engine;\n` + js('levels.ts') + js('tutorial.ts') + js('game.ts'));
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('../dist/index.html', import.meta.url), html);
cpSync(new URL('../public/', import.meta.url), new URL('../dist/', import.meta.url), { recursive: true });
console.log('dist/index.html', Math.round(html.length / 1024) + ' KB');
