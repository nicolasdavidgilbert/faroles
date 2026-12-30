// Mapa del mundo: un camino continuo con los 20 niveles de cada barrio. Se dibuja por barrios, solo los que están a la vista.
import { house, lantern, mix, pen, WORLDS } from './art.ts';
import type { World } from './art.ts';
import { countLights, trio } from './premios.ts';

export const MAP = { W: 390, H: 730, TOP: 230, BOTTOM: 150 }; // medidas de un barrio; TOP y BOTTOM, los remates del mundo
/** Sitio del nivel k (0 a 19) dentro del barrio. El camino va y viene, y enlaza con el barrio siguiente. */
export function mapNode(area: number, k: number): [number, number] {
  const row = Math.floor(k / 4), c = k % 4, x = 62 + ((row + area) % 2 ? 3 - c : c) * 89;
  return [x, MAP.H - 150 - row * 122 - Math.sin((x - 62) / 267 * Math.PI) * 16];
}
type MapState = { done(level: number): boolean; got(level: number): number; next: number; last: boolean };

export const { drawArea, drawMarker } = (() => {
const { R, C, E, P, L, Q, rnd, at, glowAt } = pen, { W, H, TOP, BOTTOM } = MAP;
const GROUND: Record<string, string[]> = {clasico:['#1c3154','#2a4470','#0f1c36'],invierno:['#d5e6f4','#f3f9fe','#9db9d3'],verano:['#efcf8d','#f8e2ae','#d9ad66'],apocalipsis:['#2f2626','#3d3130','#1d1616'],mar:['#125a86','#1b6f9e','#0c4166'],otono:['#6b3f2a','#80502f','#4d2b22'],neon:['#1c1246','#2a1c63','#110a30'],desierto:['#d59a5c','#e4b172','#b5784a'],luna:['#7d849d','#9298b0','#5f6681']};
const ROAD: Record<string, string> = {clasico:'#3b5688',invierno:'#a9c3dc',verano:'#d8a964',apocalipsis:'#55474a',mar:'#d8c794',otono:'#a8703f',neon:'#4a35a0',desierto:'#f1cd92',luna:'#b9bed0'};
const fir=(x:number,y:number,s:number,snow=false)=>at(x-s/2,y-s,s,()=>{R(.45,.82,.1,.18,.01,'#4b3527');for(let k=0;k<3;k++){const y=.02+k*.26,d=.2+k*.09;P([[.5,y],[.5+d,y+.34],[.5-d,y+.34]],snow?'#1f5a55':'#24524a');if(snow)P([[.5,y],[.5+d*.55,y+.18],[.5+d*.2,y+.14],[.5,y+.21],[.5-d*.2,y+.14],[.5-d*.55,y+.18]],'#fff')}});
const palm=(x:number,y:number,s:number)=>at(x,y,s,()=>{Q([0,0],[.02,-.5],[.14,-.8],'#6b4636',.06);for(const [a,b] of [[-.36,-.02],[-.28,-.2],[.02,-.26],[.3,-.2],[.38,0]]){pen.g.fillStyle='#23795c';pen.g.beginPath();pen.g.moveTo(.14,-.8);pen.g.quadraticCurveTo(.14+a*.6,-.96+b,.14+a,-.7+b);pen.g.quadraticCurveTo(.14+a*.5,-.8+b*.4,.14,-.8);pen.g.fill()}});
const parasol=(x:number,y:number,s:number)=>at(x,y,s,()=>{E(.1,.02,.4,.08,'#00000022');L([[0,0],[.06,-.7]],'#fff',.05);for(let i=0;i<6;i++){pen.g.fillStyle=i%2?'#fff':'#ff6f61';pen.g.beginPath();pen.g.moveTo(.06,-.72);pen.g.arc(.06,-.5,.45,Math.PI*(1+i/6),Math.PI*(1+(i+1)/6));pen.g.fill()}});
const ruin=(x:number,y:number,s:number)=>at(x-s/2,y-s,s,()=>{P([[.15,1],[.15,.25],[.3,.12],[.42,.3],[.55,.2],[.7,.42],[.85,.38],[.85,1]],'#4b3c3b');for(let i=0;i<6;i++)R(.24+i%2*.3,.4+(i>>1)*.19,.14,.11,0,i==3?'#ff8a3c':'#1a1214');L([[.3,.12],[.27,-.05]],'#8a4a30',.03)});
const crack=(x:number,y:number,s:number)=>{pen.g.save();pen.g.shadowColor='#ff6a20';pen.g.shadowBlur=pen.unit()*14;L([[x,y],[x+s*.3,y+s*.12],[x+s*.45,y-s*.06],[x+s*.8,y+s*.1],[x+s,y]],'#ff7a2a',3);pen.g.restore()};
const weed=(x:number,y:number,s:number)=>{for(const [d,k,c] of [[-9,.7,'#2f9a6a'],[0,1,'#46b57e'],[10,.6,'#37a874']] as [number,number,string][]){pen.g.strokeStyle=c;pen.g.lineWidth=7;pen.g.lineCap='round';pen.g.beginPath();pen.g.moveTo(x+d,y);pen.g.bezierCurveTo(x+d-12,y-s*k*.35,x+d+12,y-s*k*.65,x+d-2,y-s*k);pen.g.stroke()}};
const coral=(x:number,y:number,s:number)=>{for(const [a,b] of [[-.4,-.6],[0,-.9],[.4,-.6],[.2,-.4],[-.2,-.35]])L([[x,y],[x+a*s*.6,y+b*s*.5],[x+a*s,y+b*s]],'#ff7d8d',7)};
const fish=(x:number,y:number,d:number,c:string)=>at(x,y,24,()=>{E(0,0,.5,.3,c);P([[-.4*d,0],[-.75*d,-.27],[-.75*d,.27]],c);C(.27*d,-.06,.06,'#10233a')});
const tree=(x:number,y:number,s:number,c:string)=>{L([[x,y],[x,y-s*.5]],'#3a2020',s*.1);for(let i=0;i<7;i++)C(x+(rnd(i+x)-.5)*s*.55,y-s*.62+(rnd(i+x+50)-.5)*s*.4,s*.2,mix(c,i%2?'#f0b040':'#7a2020',rnd(i+x+3)*.45))};
const tower=(x:number,y:number,s:number)=>{const w=s*.5;R(x-w/2,y-s,w,s,3,'#2d1d70');R(x-w/2,y-s,w,3,1,'#5ff5ff');for(let i=0;i<12;i++)if(rnd(i+x)>.35)R(x-w/2+6+(i%3)*(w-12)/3,y-s+10+(i>>2)*13,5,6,0,['#ff4fd0','#5ff5ff','#ffe14f'][i%3])};
const cactus=(x:number,y:number,s:number)=>{L([[x,y],[x,y-s]],'#3c7a5a',11);Q([x,y-s*.4],[x+20,y-s*.38],[x+18,y-s*.7],'#3c7a5a',8);Q([x,y-s*.5],[x-19,y-s*.45],[x-17,y-s*.78],'#3c7a5a',8)};
const pyr=(x:number,y:number,s:number)=>{P([[x-s*.7,y],[x,y-s],[x+s*.7,y]],'#c98350');P([[x,y-s],[x+s*.7,y],[x+s*.18,y]],'#9c5d3c')};
const crater=(x:number,y:number,s:number)=>{E(x,y,s,s*.36,'#646b87');E(x,y+s*.07,s*.82,s*.26,'#545b76')};
const rocket=(x:number,y:number,s:number)=>at(x-s/2,y-s,s,()=>{R(.38,.25,.24,.6,.1,'#f2f4fa');P([[.38,.32],[.5,.02],[.62,.32]],'#e8604a');P([[.38,.6],[.2,.92],[.38,.84]],'#e8604a');P([[.62,.6],[.8,.92],[.62,.84]],'#e8604a');C(.5,.46,.07,'#6fc8ff');P([[.42,.86],[.5,1.1],[.58,.86]],'#ffb050')});
const deco: Record<string, ((x: number, y: number) => void)[]> = {clasico:[(x,y)=>fir(x,y,62),(x,y)=>{for(let i=0;i<3;i++)C(x-14+i*14,y-9-(i%2)*6,13,'#24524a')}],invierno:[(x,y)=>fir(x,y,68,true),(x,y)=>{C(x,y-12,15,'#fff');C(x,y-33,10,'#fff');C(x-3,y-35,1.6,'#223');C(x+4,y-35,1.6,'#223');P([[x,y-33],[x+10,y-31],[x,y-30]],'#f08322');R(x-8,y-47,16,5,1,'#26344d');R(x-5,y-55,10,10,1,'#26344d')}],verano:[(x,y)=>palm(x,y,84),(x,y)=>parasol(x,y,54)],apocalipsis:[(x,y)=>ruin(x,y,74),(x,y)=>crack(x-34,y-14,70)],mar:[(x,y)=>weed(x,y,62),(x,y)=>coral(x,y,42)],otono:[(x,y)=>tree(x,y,76,'#d9632a'),(x,y)=>tree(x,y,64,'#e0962f')],neon:[(x,y)=>tower(x,y,86),(x,y)=>tower(x,y,62)],desierto:[(x,y)=>cactus(x,y,54),(x,y)=>pyr(x,y,56)],luna:[(x,y)=>crater(x,y-10,30),(x,y)=>rocket(x,y,64)]};

const FONT = '"Trebuchet MS","Fira Sans",system-ui,sans-serif';
function wave(y: number, c: string, seed: number, amp = 12) { // todo lo que queda por encima de una orilla
  const g = pen.g; g.fillStyle = c; g.beginPath(); g.moveTo(0, y);
  for (let x = 0; x <= W; x += 6) g.lineTo(x, y + Math.sin(x / 31 + seed) * amp + Math.sin(x / 13 + seed * 2) * amp * .3);
  g.lineTo(W, y - 2 * H - TOP); g.lineTo(0, y - 2 * H - TOP); g.fill();
}
function sky(y0: number, h: number) { for (let k = 0; k < 40; k++) C(rnd(k) * W, y0 + rnd(k + 60) * h, k % 4 ? .9 : 1.7, '#fff'); }
function earth(x: number, y: number, r: number) { C(x, y, r, '#2f7fd0'); E(x - r * .32, y - r * .32, r * .47, r * .29, '#5fbf7a'); E(x + r * .36, y + r * .42, r * .37, r * .24, '#5fbf7a'); E(x, y - r * .68, r * .52, r * .13, '#ffffffcc'); }
/** Suelo del barrio; b es su borde inferior. */
function ground(area: number, b: number) {
  const t = WORLDS[area % WORLDS.length], id = t.id, c = GROUND[id], g = pen.g;
  if (!area) { g.fillStyle = c[0]; g.fillRect(0, b - 2 * H - TOP, W, 2 * H + TOP + BOTTOM); }
  else if (id === 'verano') { wave(b - 2, '#eaf6ff', 1); wave(b - 10, '#2f8fb0', 1); wave(b - 34, '#52b6c8', 2); wave(b - 52, '#f4fbff', 3, 7); wave(b - 57, c[0], 3, 7); }
  else if (id === 'mar') { wave(b - 2, '#c9b98a', 1); wave(b - 16, '#dff7ff', 2); wave(b - 21, '#2590b8', 2); wave(b - 46, c[0], 3); }
  else if (id === 'otono') { wave(b - 2, '#2590b8', 1); wave(b - 14, '#dff7ff', 2); wave(b - 19, '#c9b98a', 2); wave(b - 36, c[0], 3); }
  else if (id === 'luna') { wave(b - 2, '#8a4f5c', 1, 6); wave(b - 14, '#4a2c62', 2, 6); wave(b - 28, '#141a3a', 3, 6); sky(b - 112, 74); wave(b - 106, c[0], 1, 8); }
  else if (id === 'clasico') { wave(b - 2, '#0a0e22', 1, 8); sky(b - 112, 98); earth(area % 2 ? 274 : 116, b - 62, 20); wave(b - 118, c[0], 2, 8); }
  else { wave(b - 2, mix(GROUND[WORLDS[(area - 1) % WORLDS.length].id][0], c[0], .5), 1); wave(b - 20, c[0], 2); }
  const s = area % WORLDS.length * 50;
  for (let k = 0; k < 46; k++) E(rnd(k + s) * W, b - 130 - rnd(k + s + 500) * (H - 170), 7 + rnd(k) * 16, 2.5 + rnd(k) * 4, c[1] + '99');
  if (id === 'neon') for (let y = b - 120; y > b - H; y -= 30) L([[0, y], [W, y]], '#5ff5ff14', 1);
}
const grey = new Map<string, HTMLCanvasElement>();
function lamp(to: CanvasRenderingContext2D, t: World, x: number, y: number, s: number, on: boolean) {
  if (on) { glowAt(x, y - 4, s * 1.05, t.id === 'invierno' ? '#ffb52e' : t.glow, .75); lantern(to, x - s / 2, y - s / 2, s, 1, false, t); return; }
  let c = grey.get(t.id);
  if (!c) { // la misma luz, apagada
    c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d')!;
    lantern(g, 25, 25, 110, 1, false, t); g.globalCompositeOperation = 'source-atop'; g.fillStyle = mix(GROUND[t.id][2], '#8a94b0', .35) + 'd8'; g.fillRect(0, 0, 160, 160); grey.set(t.id, c); pen.use(to);
  }
  const z = 160 * s / 110; to.drawImage(c, x - z / 2, y - z / 2, z, z);
}
/** Dibuja un barrio con el origen en su esquina superior izquierda, y lo que asoma de los vecinos. */
function drawArea(to: CanvasRenderingContext2D, area: number, st: MapState) {
  pen.use(to); const near = [area - 1, area, area + 1].filter(a => a >= 0 && !(st.last && a > area)), off = (a: number) => (area - a) * H;
  for (const a of near) ground(a, H + off(a));
  if (st.last) { // sobre la Luna, el espacio
    const q = to.createLinearGradient(0, -TOP, 0, -40); q.addColorStop(0, '#03040c'); q.addColorStop(1, '#141a3a'); to.fillStyle = q;
    to.beginPath(); to.moveTo(0, -TOP); to.lineTo(W, -TOP); to.lineTo(W, -40); to.quadraticCurveTo(W / 2, -110, 0, -40); to.fill(); sky(-TOP, 135); earth(300, -128, 34);
  }
  // camino
  const pts: { x: number; y: number; level: number; id: string }[] = [];
  for (const a of near) for (let k = 0; k < 20; k++) { const [x, y] = mapNode(a, k); pts.push({ x, y: y + off(a), level: a * 20 + k, id: WORLDS[a % WORLDS.length].id }); }
  const line = (w: number, color: (p: typeof pts[0]) => string) => { for (let j = 0; j < pts.length - 1; j++) {
    const a = pts[j], b = pts[j + 1], d = a.x > W / 2 ? 44 : -44; to.strokeStyle = color(a); to.lineWidth = w; to.lineCap = 'round'; to.beginPath(); to.moveTo(a.x, a.y);
    if (Math.abs(a.x - b.x) < 12 && a.y - b.y < 140) to.bezierCurveTo(a.x + d, a.y - 20, b.x + d, b.y + 20, b.x, b.y); else to.lineTo(b.x, b.y);
    to.stroke();
  } };
  line(27, p => mix(GROUND[p.id][2], '#000000', .08)); line(21, p => ROAD[p.id]);
  to.setLineDash([1, 11]); line(4, p => st.done(p.level) ? '#fff3c0' : '#00000030'); to.setLineDash([]);
  // casas, adornos y luces, de lejos a cerca
  const items: [number, () => void][] = [];
  for (const a of near) {
    const t = WORLDS[a % WORLDS.length], i = a % WORLDS.length;
    for (let r = 0; r < 5; r++) {
      const y = mapNode(a, r * 4)[1] + off(a) - 34, xs = (r + a) % 2 ? [302, 215, 128] : [88, 175, 262]; // el camino gira por el otro lado
      xs.forEach((x, k) => { const yy = y + k % 2 * 5 - 3, n = (r * 3 + k + i) % 5; items.push([yy, () => {
        E(x, yy, 25, 5, '#00000026');
        if (k === 1 || n === 0) { house(to, x - 29, yy - 54, 58, r + k + i, st.done(a * 20 + r * 4 + 3) ? 1 : 0, '', '', t); pen.use(to); } else deco[t.id][n % 2](x, yy);
      }]); });
    }
    for (let k = 0; k < 20; k++) { const [x, y0] = mapNode(a, k), y = y0 + off(a); items.push([y + 20, () => {
      const i = a * 20 + k, n = st.got(i);
      if (st.done(i)) trio(to, t, x, y + 14, 1, { c: true, l: !!(n & 2), r: !!(n & 4), base: GROUND[t.id][2], glow: t.id === 'invierno' ? '#ffb52e' : t.glow });
      else { E(x, y + 15, 17, 5, '#00000040'); lamp(to, t, x, y - 6, 42, false); }
    }]); }
    if (t.id === 'mar') items.push([-9e3, () => { const b = H + off(a); fish(200, b - 330, 1, '#ffb52e'); fish(60, b - 575, -1, '#ff7d6b'); fish(330, b - 215, -1, '#ffb52e'); }]);
  }
  for (const [y, f] of items.sort((a, b) => a[0] - b[0])) if (y > -TOP && y < H + 100) f();
  // números y cartel, siempre por encima
  to.textAlign = 'center'; to.textBaseline = 'middle';
  for (const p of pts) {
    if (p.y < -40 || p.y > H + 40) continue;
    const on = st.done(p.level), can = p.level <= st.next + 2, s = String(p.level + 1); to.font = `700 13px ${FONT}`; const w = to.measureText(s).width + 13;
    R(p.x - w / 2, p.y + 13, w, 18, 9, on ? '#ffe9a8' : can ? '#ffffff' : '#0c1222cc'); to.fillStyle = on || can ? '#2b1c05' : '#dfe6f5'; to.fillText(s, p.x, p.y + 22.5);
  }
  for (const a of near) {
    const t = WORLDS[a % WORLDS.length], lap = Math.floor(a / WORLDS.length), s = t.name + (lap ? ` ${lap + 1}` : ''), y = H + off(a) - 72; if (y < -80 || y > H + 80) continue;
    to.font = `700 21px ${FONT}`; const w = Math.max(to.measureText(s).width, 118) + 36, x = mapNode(a, 0)[0] < W / 2 ? W - w - 16 : 16;
    for (const q of [x + 22, x + w - 22]) L([[q, y], [q, y + 44]], '#5b3d28', 6);
    R(x, y - 26, w, 52, 12, t.page); to.strokeStyle = t.accent; to.lineWidth = 2.5; to.stroke();
    to.fillStyle = t.accent; to.fillText(s, x + w / 2, y - 7); to.font = `13px ${FONT}`; to.fillStyle = '#fff';
    let n = 0; for (let k = 0; k < 20; k++) if (st.done(a * 20 + k)) n += countLights(st.got(a * 20 + k));
    if (!n) { to.fillText(`Niveles ${a * 20 + 1} a ${a * 20 + 20}`, x + w / 2, y + 13); continue; }
    const m = to.measureText(`${n} de 60`).width; lantern(to, x + w / 2 - m / 2 - 14, y + 3, 19, 1, false, t); pen.use(to); to.textAlign = 'left'; to.fillStyle = '#fff'; to.fillText(`${n} de 60`, x + w / 2 - m / 2 + 9, y + 13); to.textAlign = 'center';
  }
  if (st.last) { to.textAlign = 'left'; to.fillStyle = '#fff'; to.font = `700 17px ${FONT}`; to.fillText('Y el viaje sigue…', 24, -128); to.font = `14px ${FONT}`; to.fillStyle = '#c3cbe6'; to.fillText(`Niveles ${area * 20 + 21} en adelante`, 24, -106); }
}
/** «Estás aquí»: ocupa 130 × 130 y el nivel queda en (65, 85). */
function drawMarker(to: CanvasRenderingContext2D, t: World, label: string) {
  pen.use(to); glowAt(65, 79, 48, '#ffffff', .75); C(65, 79, 29, '#fff'); C(65, 79, 25, t.page); lamp(to, t, 65, 79, 46, true);
  R(26, 15, 78, 26, 13, '#fff'); P([[58, 40], [72, 40], [65, 49]], '#fff'); to.fillStyle = '#2b1c05'; to.font = `700 14px ${FONT}`; to.textAlign = 'center'; to.textBaseline = 'middle'; to.fillText('Estás aquí', 65, 28);
  to.font = `700 13px ${FONT}`; const w = to.measureText(label).width + 15; R(65 - w / 2, 99, w, 19, 9.5, '#fff'); to.fillStyle = '#2b1c05'; to.fillText(label, 65, 109);
}
return { drawArea, drawMarker };
})();
