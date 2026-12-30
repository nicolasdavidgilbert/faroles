// Dibujo de los barrios: cada mundo tiene paisaje, casas, luz y colores propios.
export type World = { id: string; name: string; sub: string; light: string; sky: string[]; ground: string; shade: string; tile: string; lit: string; beam: string; glow: string; pane?: string; page: string; accent: string; walls: string[]; neon?: string[];
  back(w: number, h: number): void; build(glow: number, seed: number): number; lamp(): void; front?(w: number, h: number, t: number): void };
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const box = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

export type Mood = 'scared' | 'sad' | 'happy' | 'shock' | 'scaredzz' | 'sadzz' | 'shockzz';
export const { WORLDS, house, lantern, scene, pen } = (() => {
let g: CanvasRenderingContext2D; // lienzo en uso; los dibujos de casas y luces van en una casilla de 1 × 1
const unit=()=>Math.hypot(g.getTransform().a,g.getTransform().b); // las sombras se miden en píxeles reales
const fall=(v:number,n:number)=>((v%n)+n)%n;
const R=(x:number,y:number,w:number,h:number,r:number,c:string)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
const C=(x:number,y:number,r:number,c:string)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
const E=(x:number,y:number,a:number,b:number,c:string)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill()};
const P=(p:number[][],c:string)=>{g.fillStyle=c;g.beginPath();p.forEach((q,i)=>g[i?'lineTo':'moveTo'](q[0],q[1]));g.closePath();g.fill()};
const L=(p:number[][],c:string,w:number)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap=g.lineJoin='round';g.beginPath();p.forEach((q,i)=>g[i?'lineTo':'moveTo'](q[0],q[1]));g.stroke()};
const Q=(a:number[],b:number[],d:number[],c:string,w:number)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(a[0],a[1]);g.quadraticCurveTo(b[0],b[1],d[0],d[1]);g.stroke()};
const rnd=(n:number)=>{const v=Math.sin(n*127.1+11.7)*43758.5;return v-Math.floor(v)};
const at=(x:number,y:number,s:number,f:()=>void)=>{g.save();g.translate(x,y);g.scale(s,s);f();g.restore()};
const glowAt=(x:number,y:number,r:number,c:string,a=.6)=>{const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,c+Math.round(a*255).toString(16).padStart(2,'0'));q.addColorStop(1,c+'00');g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
// apagado -> encendido
const dim=(c:string,o:number,T:World)=>mix(mix(T.shade,c,.5),c,o);
const win=(x:number,y:number,w:number,h:number,o:number,T:World,r=.03)=>R(x,y,w,h,r,mix(T.pane||'#141d33',T.glow,o));
const clasico: World = {id:"clasico",light:"",name:'Casco antiguo',sub:'Donde empieza todo',sky:['#0b1428','#1a2a4c'],ground:'#223357',shade:'#33415f',tile:'#223357',lit:'#f2b04a',beam:'#fff3c4',glow:'#ffe08a',page:'#101c33',accent:'#ffc75a',
 walls:['#d9694a','#3f9c93','#dda13b','#c95f7d'],
 back(w,h){stars(w,h*.6);C(w-50,46,20,'#f6ecd8')},
 build(o,n){const T=this,c=T.walls[n%4];R(.12,.34,.76,.58,.05,dim(c,o,T));P([[.04,.4],[.24,.1],[.76,.1],[.96,.4]],dim('#7d3427',o,T));return 1},
 lamp(){L([[0,.12],[0,.36]],'#30200c',.07);L([[-.13,.36],[.13,.36]],'#30200c',.07);P([[-.2,-.2],[.2,-.2],[.12,.14],[-.12,.14]],'#fffbe6');P([[-.25,-.2],[0,-.38],[.25,-.2]],'#30200c')}};
const stars=(w:number,h:number,c='#dce6ff',n=40)=>{for(let i=0;i<n;i++)C(rnd(i)*w,rnd(i+99)*h,i%4?.9:1.6,c)};
const invierno: World = {id:"invierno",light:"están cubiertos de nieve",name:'Invierno',sub:'Nieve, abetos y aurora',sky:['#0d1b3a','#31598a'],ground:'#e4f1fb',shade:'#4a6285',tile:'#5d7ea8',lit:'#ffd58a',beam:'#fffbe8',glow:'#ffd76e',page:'#12264a',accent:'#bfe6ff',
 walls:['#a8483f','#4d7ea8','#8a5a3c','#5e7f6b'],
 back(w,h){for(const [y,c,a] of [[70,'#5dffc0',.3],[92,'#7fb8ff',.25]]){g.save();g.globalAlpha=(a as number)/7;g.strokeStyle=c as string;for(let k=1;k<10;k++){g.lineWidth=k*6;g.beginPath();g.moveTo(-20,y as number);g.bezierCurveTo(w*.3,(y as number)-70,w*.55,(y as number)+50,w+20,(y as number)-40);g.stroke()}g.restore()}
  stars(w,h*.5);P([[-20,h],[70,h-165],[150,h-60],[220,h-185],[330,h-70],[380,h-130],[w+30,h]],'#3d6594');P([[70,h-165],[98,h-128],[78,h-136],[58,h-122],[45,h-133]],'#eaf6ff');P([[220,h-185],[250,h-152],[226,h-160],[205,h-146],[192,h-158]],'#eaf6ff');
  for(const [x,s] of [[18,86],[118,64],[262,70],[368,92]])at(x-s/2,h-46-s*.95,s,()=>{R(.45,.8,.1,.2,.01,'#4b3527');for(let k=0;k<3;k++){const y=.08+k*.25,d=.2+k*.09;P([[.5,y],[.5+d,y+.32],[.5-d,y+.32]],'#1f5a55');P([[.5,y],[.5+d*.55,y+.17],[.5+d*.2,y+.13],[.5,y+.2],[.5-d*.2,y+.13],[.5-d*.55,y+.17]],'#eaf6ff')}})},
 build(o,n){const T=this,c=T.walls[n%4];R(.66,.06,.12,.24,.02,dim('#6b4a3e',o,T));R(.64,.03,.16,.07,.03,'#f4fbff');R(.13,.38,.74,.54,.03,dim(c,o,T));for(let k=0;k<3;k++)R(.13,.5+k*.14,.74,.015,0,'#00000022');
  P([[.03,.43],[.5,.08],[.97,.43]],dim('#f4fbff',.45+.55*o,T));for(let k=0;k<7;k++)C(.09+k*.137,.43,.055,dim('#f4fbff',.45+.55*o,T));R(.08,.88,.84,.07,.035,'#eef8ff');return 1},
 lamp(){L([[0,.1],[0,.36]],'#26344d',.07);E(0,.38,.2,.05,'#f4fbff');R(-.17,-.18,.34,.32,.05,'#fff6d8');L([[0,-.18],[0,.14]],'#26344d',.03);P([[-.24,-.16],[0,-.36],[.24,-.16]],'#26344d');P([[-.24,-.2],[-.1,-.33],[0,-.42],[.1,-.33],[.24,-.2],[.1,-.25],[0,-.22],[-.1,-.26]],'#f4fbff')},
 front(w,h,t){for(let i=0;i<55;i++)C(fall(rnd(i+5)*w+Math.sin(t*.7+i)*9,w),fall(rnd(i+300)*h+t*(10+rnd(i)*16),h),1+rnd(i)*2,'#ffffffcc')}};
const verano: World = {id:"verano",light:"son farolillos de papel",name:'Verano',sub:'Playa al atardecer',sky:['#3b2a6b','#ff7e5f','#ffcf7a'],ground:'#f1d59a',shade:'#6a4a72',tile:'#8a5f7c',lit:'#ffe27a',beam:'#ffffff',glow:'#fff0a0',pane:'#3a2347',page:'#33214f',accent:'#ffb35c',
 walls:['#ff6f61','#2bb6b0','#ffb52e','#4e8fe0'],
 back(w,h){glowAt(w*.5,h-112,120,'#fff1a8',.8);C(w*.5,h-112,42,'#fff0b0');R(0,h-110,w,70,0,'#2f7f9f');for(let i=0;i<14;i++)R(w*.5-38+rnd(i)*50-i*1.5,h-106+i*4.6,30+rnd(i+9)*26,2,1,'#ffe3a0aa');P([[250,h-88],[290,h-88],[282,h-78],[258,h-78]],'#fff');P([[270,h-128],[270,h-90],[292,h-90]],'#ffefe0');
  for(const [x,s,d] of [[26,150,1],[w-28,170,-1]])at(x,h-46,s,()=>{Q([0,.05],[.02*d,-.5],[.16*d,-.86],'#5b3a3a',.055);for(const [a,b] of [[-.36,-.02],[-.28,-.24],[.02,-.34],[.3,-.24],[.38,0]]){g.fillStyle='#1f6b54';g.beginPath();g.moveTo(.16*d,-.86);g.quadraticCurveTo(.16*d+a*.6,-.86+b-.16,.16*d+a,-.8+b+.1);g.quadraticCurveTo(.16*d+a*.5,-.9+b*.4+.05,.16*d,-.86);g.fill()}C(.13*d,-.83,.03,'#7a4a2c');C(.19*d,-.82,.03,'#7a4a2c')})},
 build(o,n){const T=this,c=T.walls[n%4];L([[.22,.8],[.22,.95]],'#6b4636',.05);L([[.78,.8],[.78,.95]],'#6b4636',.05);const w=dim('#fff4e0',o,T),k=dim(c,o,T);R(.14,.36,.72,.5,.02,w);for(let i=0;i<4;i++)R(.14+i*.206,.36,.103,.5,0,k);P([[.04,.4],[.5,.06],[.96,.4]],k);P([[.16,.4],[.5,.15],[.84,.4]],w);R(.1,.85,.8,.05,.02,dim('#a9714b',o,T));return 1},
 lamp(){L([[0,-.4],[0,-.3]],'#5b2a3a',.04);E(0,-.03,.25,.26,'#fff7cf');for(const a of [.09,.18])g.strokeStyle='#ff8a5c',g.lineWidth=.025,g.beginPath(),g.ellipse(0,-.03,a,.26,0,0,7),g.stroke();R(-.1,-.32,.2,.06,.02,'#e0523f');R(-.1,.2,.2,.06,.02,'#e0523f');L([[0,.26],[0,.4]],'#e0523f',.04)}};
const otono: World = {id:"otono",light:"son calabazas",name:'Otoño',sub:'Hojas, calabazas y niebla',sky:['#2a1a3f','#8f4030','#d98a3d'],ground:'#5a3524',shade:'#4a3340',tile:'#57384a',lit:'#ffab3d',beam:'#fff0b8',glow:'#ffcb52',pane:'#221426',page:'#2a1a30',accent:'#ff9a3d',
 walls:['#8c4f38','#6d6a3c','#a3643a','#74485a'],
 back(w,h){C(62,60,30,'#ffe3b0');for(const [x,s,c] of [[30,170,'#c4502a'],[140,130,'#dd8a2c'],[258,140,'#b23a2c'],[360,180,'#d9742a']]){L([[x,h-40],[x,h-40-s*.5]],'#3a2020',s*.07);L([[x,h-40-s*.3],[x+s*.16,h-40-s*.55]],'#3a2020',s*.035);for(let i=0;i<9;i++)C(x+(rnd(i+x)-.5)*s*.55,h-40-s*.62+(rnd(i+x+50)-.5)*s*.42,s*.17,mix(c,i%2?'#f0b040':'#7a2020',rnd(i+x+3)*.45))}
  R(0,h-72,w,22,11,'#ffd9a022')},
 build(o,n){const T=this,c=T.walls[n%4];R(.2,.05,.11,.28,.01,dim('#5e3a34',o,T));R(.13,.38,.74,.54,.02,dim(c,o,T));L([[.15,.9],[.15,.4]],dim('#3c241c',o,T),.035);L([[.85,.9],[.85,.4]],dim('#3c241c',o,T),.035);P([[.02,.43],[.36,.12],[.5,.02],[.64,.12],[.98,.43]],dim('#4a2740',o,T));at(.86,.86,.2,()=>{for(const a of [-.25,.25,0])E(a,0,.3,.36,mix('#8a4420','#f08322',.4+.6*o));L([[0,-.34],[.06,-.5]],'#4f6b2e',.12)});return 1},
 lamp(){for(const a of [-.17,.17,0])E(a,.03,.2,.27,a?'#ee7a1c':'#ff9630');L([[0,-.22],[.06,-.36]],'#4f6b2e',.08);for(const d of [-1,1])P([[.05*d,-.02],[.19*d,-.02],[.12*d,-.13]],'#fff3a8');P([[-.2,.08],[-.1,.13],[0,.09],[.1,.13],[.2,.08],[.1,.22],[-.1,.22]],'#fff3a8')},
 front(w,h,t){for(let i=0;i<20;i++)at(fall(rnd(i+4)*w+Math.sin(t*.8+i)*16+t*5,w),fall(rnd(i+70)*h+t*(12+rnd(i)*12),h),7,()=>{g.rotate(rnd(i)*6+t*(rnd(i+9)-.5)*2);E(0,0,.75,.38,['#f0a030','#d9502a','#ffcf60'][i%3])})}};
const apocalipsis: World = {id:"apocalipsis",light:"son bidones con fuego",name:'Apocalipsis',sub:'Ruinas y bidones con fuego',sky:['#1c0d12','#6b1f1a','#d0562a'],ground:'#2b2422',shade:'#352a2c',tile:'#3b3233',lit:'#e8702a',beam:'#ffe0a0',glow:'#ff9a3c',pane:'#120d0f',page:'#1d1416',accent:'#ff7a33',
 walls:['#6f655f','#7a5c4c','#5d6660','#80705a'],
 back(w,h){glowAt(w*.68,h-120,130,'#ffb060',.7);C(w*.68,h-128,34,'#ffc27a');const c='#3a1a1c';for(const [x,y,q] of [[0,130,52],[60,175,40],[112,110,46],[172,190,38],[222,120,44],[280,205,42],[334,145,60]]){P([[x,h],[x,h-y],[x+q*.3,h-y-12],[x+q*.45,h-y+16],[x+q*.7,h-y+4],[x+q,h-y+26],[x+q,h]],c);for(let i=0;i<8;i++)if(rnd(i+x)>.45)R(x+7+(i%2)*18,h-y+36+(i>>1)*20,7,10,0,i==5?'#ff8a3c':'#210e12')}
  L([[172,h-190],[160,h-222]],c,3);L([[20,h-46],[60,h-128],[52,h-46]],'#1a1012',4);
  for(let i=0;i<4;i++){g.save();g.translate(70+i*95,60+i%2*26);g.scale(1,.26);glowAt(0,0,95,'#120808',.4);g.restore()}},
 build(o,n){const T=this,c=dim(T.walls[n%4],o,T),f=n%2;P(f?[[.12,.93],[.12,.22],[.27,.14],[.36,.27],[.5,.2],[.6,.33],[.74,.26],[.88,.42],[.88,.93]]:[[.12,.93],[.12,.4],[.26,.3],[.4,.34],[.5,.17],[.68,.12],[.76,.24],[.88,.2],[.88,.93]],c);
  L(f?[[.27,.14],[.25,.02]]:[[.68,.12],[.71,0]],'#8a4a30',.025);L([[.8,.5],[.74,.6],[.8,.68],[.76,.78]],'#00000066',.02);L([[.2,.45],[.25,.55],[.19,.62]],'#00000066',.02);P([[.04,.95],[.12,.84],[.24,.89],[.34,.95]],dim('#544b48',o,T));P([[.68,.95],[.78,.87],[.93,.9],[.98,.95]],dim('#544b48',o,T));return 2},
 lamp(){P([[-.2,-.06],[-.14,-.26],[-.07,-.18],[.01,-.42],[.09,-.2],[.15,-.3],[.2,-.06]],'#ff7a22');P([[-.11,-.05],[-.06,-.17],[.01,-.3],[.07,-.15],[.11,-.05]],'#fff0a0');R(-.21,-.07,.42,.44,.04,'#4a3a3a');R(-.23,-.09,.46,.06,.03,'#7a5a4a');R(-.23,.12,.46,.045,.02,'#6a4a40');for(const x of [-.1,.03])R(x,0,.07,.08,.02,'#ffb050')},
 front(w,h,t){for(let i=0;i<30;i++)C(fall(rnd(i+8)*w+Math.sin(t+i)*8,w),fall(rnd(i+140)*h-t*(9+rnd(i)*16),h),.8+rnd(i)*1.4,i%2?'#ffb060':'#ff6a30')}};
const neon: World = {id:"neon",light:"son tubos de neón",name:'Ciudad neón',sub:'Lluvia y rótulos brillantes',sky:['#0a0620','#2a0f55','#7a1f7a'],ground:'#1b1240',shade:'#2a2352',tile:'#2c2560',lit:'#e23fb0',beam:'#a8fbff',glow:'#5ff5ff',pane:'#0c0824',page:'#130c30',accent:'#5ff5ff',
 walls:['#3a2f86','#5a2a80','#24507f','#702a68'],neon:['#ff4fd0','#5ff5ff','#ffe14f','#7dff8a'],
 back(w,h){for(const [x,y,q] of [[-6,170,58],[56,220,40],[100,150,50],[154,235,44],[202,175,52],[258,215,42],[304,160,44],[350,230,50]]){R(x,h-y,q,y,2,'#1d1145');for(let i=0;i<24;i++)if(rnd(i+x)>.5)R(x+6+(i%4)*9,h-y+12+(i>>2)*17,5,6,0,['#ff4fd0','#5ff5ff','#8a6cff'][i%3]+'99')}R(154+18,h-262,3,30,0,'#1d1145');C(173.5,h-262,3,'#ff4f6a')},
 build(o,n){const T=this,k=T.neon[n%4],c=dim(T.walls[n%4],o,T);R(.14,.14,.72,.79,.03,c);R(.1,.12,.8,.06,.02,dim('#8a7cd8',o,T));R(.6,.03,.14,.1,.01,dim('#8a7cd8',o,T));g.save();if(o){g.shadowColor=k;g.shadowBlur=.16*unit()}const nn=o?k:mix(T.shade,k,.35);g.strokeStyle=nn;g.lineWidth=.03;g.beginPath();g.roundRect(.2,.22,.6,.13,.05);g.stroke();for(let i=0;i<4;i++)R(.26+i*.13,.265,.08,.04,.01,nn);L([[.14,.9],[.86,.9]],nn,.03);g.restore();return 1},
 lamp(){g.save();g.shadowColor='#5ff5ff';g.shadowBlur=.2*unit();L([[0,.36],[0,.12]],'#120a30',.08);L([[-.14,.37],[.14,.37]],'#120a30',.07);R(-.09,-.38,.18,.5,.09,'#e8ffff');g.restore();g.strokeStyle='#120a30';g.lineWidth=.035;g.beginPath();g.roundRect(-.09,-.38,.18,.5,.09);g.stroke()},
 front(w,h,t){for(let i=0;i<45;i++){const x=fall(rnd(i+2)*w-t*50,w),y=fall(rnd(i+44)*h+t*217,h);L([[x,y],[x-3,y+13]],'#a8c8ff55',1)}}};
const mar: World = {id:"mar",light:"son medusas",name:'Bajo el mar',sub:'Caracolas y medusas',sky:['#1f8fb0','#0f5583','#0a2f5c'],ground:'#c9b98a',shade:'#1f4a70',tile:'#175a83',lit:'#6fe3cf',beam:'#f4fffb',glow:'#fff2a0',pane:'#0b2745',page:'#0a2a4c',accent:'#7af0dc',
 walls:['#ff8f7a','#f2b54e','#b98ae0','#5fc7b0'],
 back(w,h){for(let i=0;i<5;i++)P([[40+i*75,-5],[75+i*75,-5],[40+i*62,h],[-30+i*62,h]],'#ffffff10');P([[0,h],[0,h-110],[60,h-130],[110,h-70],[180,h-60],[250,h-110],[320,h-140],[w,h-90],[w,h]],'#0c3a63');
  for(const [x,s,c] of [[22,120,'#2f9a6a'],[40,90,'#46b57e'],[205,110,'#2f9a6a'],[368,130,'#46b57e'],[350,95,'#2f9a6a']]){g.strokeStyle=c;g.lineWidth=8;g.lineCap='round';g.beginPath();g.moveTo(x,h-40);g.bezierCurveTo(x-22,h-40-s*.35,x+22,h-40-s*.65,x-4,h-40-s);g.stroke()}
  for(const [x,y,d,c] of [[120,60,1,'#ffb52e'],[150,78,1,'#ffb52e'],[290,46,-1,'#ff7d6b']])at(x,y,24,()=>{E(0,0,.5,.3,c);P([[-.4*d,0],[-.75*d,-.27],[-.75*d,.27]],c);C(.27*d,-.06,.06,'#10233a')})},
 build(o,n){const T=this,c=dim(T.walls[n%4],o,T),d=mix(c,'#ffffff',.25);if(n%2){P([[.1,.93],[.2,.5],[.34,.28],[.52,.06],[.66,.28],[.8,.5],[.9,.93]],c);for(const [y,a] of [[.3,.17],[.44,.25],[.9,.38]])Q([.5-a,y],[.5,y+.1],[.5+a,y],d,.035)}
  else{g.fillStyle=c;g.beginPath();g.moveTo(.1,.93);g.bezierCurveTo(-.04,.2,.3,.1,.5,.1);g.bezierCurveTo(.7,.1,1.04,.2,.9,.93);g.closePath();g.fill();for(const a of [-.3,-.15,0,.15,.3])Q([.5+a*.4,.92],[.5+a*1.25,.5],[.5+a,.17+Math.abs(a)*.3],d,.022)}return 1},
 lamp(){for(const x of [-.14,-.05,.05,.14])Q([x,0],[x+.08,.18],[x-.02,.36],'#ff9fd8',.04);g.fillStyle='#fff0fb';g.beginPath();g.moveTo(-.26,.03);g.bezierCurveTo(-.26,-.44,.26,-.44,.26,.03);g.quadraticCurveTo(.17,.1,.09,.03);g.quadraticCurveTo(0,.1,-.09,.03);g.quadraticCurveTo(-.17,.1,-.26,.03);g.fill();g.strokeStyle='#c4509a';g.lineWidth=.035;g.stroke();for(const x of [-.08,.08])C(x,-.1,.028,'#7a2a60')},
 front(w,h,t){for(let i=0;i<24;i++){g.strokeStyle='#ffffff88';g.lineWidth=1;g.beginPath();g.arc(rnd(i+3)*w+Math.sin(t+i)*4,fall(rnd(i+88)*h-t*(10+rnd(i)*14),h),1.5+rnd(i)*4,0,7);g.stroke()}}};
const desierto: World = {id:"desierto",light:"son candiles",name:'Desierto',sub:'Adobe, dunas y candiles',sky:['#1b1f55','#7a3f7c','#f09a6a'],ground:'#d99a5b',shade:'#5b3f5e',tile:'#7d4d58',lit:'#ffc861',beam:'#fffbe0',glow:'#ffdf80',pane:'#35203a',page:'#2c1e46',accent:'#ffbe6b',
 walls:['#d98a55','#e8b57a','#c46b4a','#e0c08a'],
 back(w,h){stars(w,h*.45);g.fillStyle='#fff1cf';g.beginPath();g.arc(w-70,52,20,.35,4.1);g.quadraticCurveTo(w-68,54,w-51,59);g.fill();g.fillStyle='#b0607a';g.beginPath();g.moveTo(0,h);g.lineTo(0,h-95);g.quadraticCurveTo(110,h-150,210,h-88);g.quadraticCurveTo(310,h-140,w,h-100);g.lineTo(w,h);g.fill();P([[110,h-80],[165,h-158],[220,h-80]],'#8f4a6c');P([[165,h-158],[220,h-80],[180,h-80]],'#6d3860');
  for(const [x,s] of [[20,90],[366,110]]){L([[x,h-40],[x,h-40-s]],'#3c7a5a',13);Q([x,h-40-s*.4],[x+24,h-40-s*.38],[x+22,h-40-s*.7],'#3c7a5a',9);Q([x,h-40-s*.55],[x-22,h-40-s*.5],[x-20,h-40-s*.8],'#3c7a5a',9)}},
 build(o,n){const T=this,c=dim(T.walls[n%4],o,T),d=mix(c,'#000000',.22);if(n%2){R(.12,.4,.76,.53,.05,c);g.fillStyle=dim('#3f8f9c',o,T);g.beginPath();g.arc(.5,.41,.3,Math.PI,0);g.fill();L([[.5,.11],[.5,.02]],d,.03);C(.5,.03,.035,dim('#ffd36b',o,T))}else{R(.12,.3,.76,.63,.05,c);for(let i=0;i<4;i++)R(.12+i*.206,.2,.14,.14,.02,c);R(.12,.35,.76,.03,0,d)}for(const x of [.2,.8])L([[x-.03,.44],[x+.03,.44]],d,.035);return 1},
 lamp(){Q([-.12,-.24],[0,-.46],[.12,-.24],'#7a3f1c',.035);P([[-.2,-.06],[-.1,-.26],[.1,-.26],[.2,-.06],[.2,.1],[.1,.26],[-.1,.26],[-.2,.1]],'#fff3c0');for(const x of [-.1,0,.1])L([[x,-.26],[x*1.5,0],[x,.26]],'#b8651f',.028);R(-.14,-.3,.28,.07,.02,'#7a3f1c');R(-.14,.24,.28,.08,.02,'#7a3f1c')}};
const luna: World = {id:"luna",light:"son focos",name:'Base lunar',sub:'Cúpulas con la Tierra de fondo',sky:['#03040c','#0d1230'],ground:'#8d93a8',shade:'#3a415c',tile:'#3d4462',lit:'#8fd0ff',beam:'#ffffff',glow:'#c8f4ff',pane:'#10162c',page:'#0b0f22',accent:'#8fd0ff',
 walls:['#e6e9f2','#f0a24e','#9fb4e8','#e87a6a'],
 back(w,h){stars(w,h*.8,'#fff',80);g.save();g.translate(w-390,0);C(300,72,44,'#2f7fd0');g.save();g.beginPath();g.arc(300,72,44,0,7);g.clip();E(286,58,20,13,'#5fbf7a');E(318,88,18,11,'#5fbf7a');E(300,44,26,6,'#ffffffcc');E(280,92,24,5,'#ffffffaa');E(338,90,34,56,'#04081a88');g.restore();g.restore();
  g.fillStyle='#5a6080';g.beginPath();g.moveTo(0,h);g.lineTo(0,h-80);g.quadraticCurveTo(80,h-125,170,h-74);g.quadraticCurveTo(280,h-110,w,h-70);g.lineTo(w,h);g.fill();for(const [x,y,a] of [[60,86,16],[240,76,20],[340,68,11]])E(x,h-y,a,a*.3,'#474d6b');at(96,h-140,60,()=>{g.rotate(.12);R(.38,.3,.24,.6,.1,'#f2f4fa');P([[.38,.36],[.5,.06],[.62,.36]],'#e8604a');P([[.38,.66],[.22,.95],[.38,.88]],'#e8604a');P([[.62,.66],[.78,.95],[.62,.88]],'#e8604a');C(.5,.5,.07,'#6fc8ff')})},
 build(o,n){const T=this,c=dim(T.walls[n%4],o,T),d=mix(c,'#1a2040',.3);if(n%2){R(.14,.24,.72,.69,.12,c);R(.14,.34,.72,.04,0,d);L([[.3,.24],[.3,.08]],d,.03);E(.3,.09,.13,.05,d);C(.3,.05,.03,o?'#ff6a5a':d)}else{g.fillStyle=c;g.beginPath();g.arc(.5,.55,.41,Math.PI,0);g.lineTo(.91,.93);g.lineTo(.09,.93);g.fill();g.strokeStyle=d;g.lineWidth=.025;g.beginPath();g.arc(.5,.55,.41,Math.PI,0);g.stroke();Q([.5,.14],[.28,.25],[.22,.5],d,.02);Q([.5,.14],[.72,.25],[.78,.5],d,.02)}R(.06,.89,.88,.06,.02,d);return 1},
 lamp(){for(const x of [-.17,.17])L([[0,.12],[x,.37]],'#1c2240',.05);L([[0,.12],[0,.3]],'#1c2240',.05);C(0,-.09,.23,'#fafeff');g.strokeStyle='#1c2240';g.lineWidth=.045;g.beginPath();g.arc(0,-.09,.23,0,7);g.stroke();R(-.13,.1,.26,.07,.02,'#1c2240');Q([-.12,-.12],[-.08,-.22],[.01,-.24],'#7fc6ff',.03)}};
const WORLDS: World[] = [clasico, invierno, verano, apocalipsis, mar, otono, neon, desierto, luna];

/** Cara de una casa: las ventanas son los ojos. «zz» al final = parpadeo. */
function face(mood: Mood, world: World) {
  const ink = '#17131f', shut = mood.endsWith('zz'), m = mood.replace('zz', '');
  for (const s of [-1, 1]) {
    const x = .5 + s * .165, y = .63;
    if (m === 'happy') { C(x, y, .118, mix(world.glow, '#ffffff', .35)); g.strokeStyle = ink; g.lineWidth = .042; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + .03, .062, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); continue; }
    const r = m === 'shock' ? .132 : m === 'scared' ? .125 : .115, p = m === 'shock' ? .045 : .058;
    if (shut) L([[x - r * .8, y + .02], [x + r * .8, y + .02]], ink, .04);
    else { C(x, y, r, '#ffffff'); C(x, y + (m === 'sad' ? .022 : 0), p, ink); }
    if (m !== 'sad') L([[x - s * .075, y - r - .045], [x + s * .085, y - r + .002]], ink, .03);
  }
  if (m === 'happy') { g.fillStyle = '#7a1f2b'; g.beginPath(); g.moveTo(.41, .785); g.quadraticCurveTo(.5, .925, .59, .785); g.closePath(); g.fill(); }
  else if (m === 'shock') E(.5, .84, .043, .054, ink);
  else if (m === 'scared') L(Array.from({ length: 13 }, (_, i) => [.5 + (i - 6) * .018, .835 + Math.sin(i * 1.6) * .014]), ink, .03);
  else Q([.435, .85], [.5, .81], [.565, .85], ink, .034);
}

// Cada casa se dibuja una vez por estado y se reutiliza: un tablero grande no recalcula nada al animarse.
const kept = new Map<string, HTMLCanvasElement>();
function house(to: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, glow: number, label = '', state = '', world = WORLDS[0], mood: Mood | '' = '') {
  const o = Math.round(Math.min(1, Math.max(0, glow)) * 10) / 10, m = to.getTransform(), k = m.a, n = seed % 4, side = Math.ceil(s * k * 1.4);
  if (side < 1) return;
  const key = [world.id, n, o, label, state, side, mood].join();
  let c = kept.get(key);
  if (!c) {
    if (kept.size > 500) kept.clear();
    c = document.createElement('canvas'); c.width = c.height = side; kept.set(key, c);
    g = c.getContext('2d')!; g.scale(side / 1.4, side / 1.4); g.translate(.2, .2);
    const kind = world.build(o, n);
    if (mood) {
      face(mood, world);
      if (label) { // el número, en el tejado
        const ok = state === 'ok', b = s < 42 ? 1.22 : 1; C(.5, .225, .215 * b, ok ? '#7a5312' : '#ffffff'); C(.5, .225, .19 * b, ok ? '#ffe9a8' : state === 'over' ? '#b3261e' : '#0c1222');
        g.fillStyle = ok ? '#3d2806' : '#fff'; g.font = `700 ${.36 * b}px "Trebuchet MS",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, .5, .24);
      }
    } else if (label) {
      R(.27, .42, .46, .45, .09, state === 'over' ? '#b3261e' : state === 'ok' ? '#ffe9a8' : '#0c1222');
      g.strokeStyle = state === 'over' ? '#fff' : '#ffffff55'; g.lineWidth = state === 'over' ? .035 : .015; g.stroke();
      g.fillStyle = state === 'ok' ? '#3d2806' : '#fff'; g.font = '700 .39px "Trebuchet MS",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, .5, .665);
    } else if (kind === 2) { win(.22, .46, .16, .2, o, world, .01); win(.5, .5, .18, .16, n % 2 ? 0 : o, world, .01); win(.46, .74, .13, .19, 0, world, .01); }
    else for (const a of [.22, .57]) win(a, .52, .21, .24, o, world);
  }
  to.save(); to.setTransform(1, 0, 0, 1, 0, 0);
  to.drawImage(c, Math.round((x - s * .2) * k + m.e), Math.round((y - s * .2) * k + m.f)); to.restore();
}
function lantern(to: CanvasRenderingContext2D, x: number, y: number, s: number, pop: number, bad: boolean, world = WORLDS[0]) {
  if (pop <= 0) return;
  g = to;
  at(x + s / 2, y + s / 2, s * pop, () => {
    world.lamp();
    if (!bad) return;
    C(.27, -.27, .2, '#fff'); C(.27, -.27, .165, '#c9301c'); L([[.27, -.36], [.27, -.26]], '#fff', .055); C(.27, -.175, .03, '#fff');
  });
}
/** Paisaje de w × h con «n» casas, de las que «lit» están encendidas. */
function scene(to: CanvasRenderingContext2D, world: World, w: number, h: number, n: number, lit: number, faces = false) {
  g = to; const q = g.createLinearGradient(0, 0, 0, h - 40);
  world.sky.forEach((c, i) => q.addColorStop(i / (world.sky.length - 1), c)); g.fillStyle = q; g.fillRect(0, 0, w, h); world.back(w, h);
  g.fillStyle = world.ground; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h - 46); g.quadraticCurveTo(w / 2, h - 58, w, h - 46); g.lineTo(w, h); g.fill();
  if (!n) return;
  const s = w / n * .86;
  for (let i = 0; i < n; i++) house(to, i * w / n + s * .03, h - 34 - s * .95 - i % 2 * 6, s, i, i < lit ? 1 : 0, '', '', world, !faces ? '' : i < lit ? 'happy' : 'sadzz');
  for (let i = 1; i < n; i++) if (i <= lit) { g = to; const x = i * w / n - 3, y = h - 38; glowAt(x, y - 8, 52, world.glow); lantern(to, x - 23, y - 23, 46, 1, false, world); }
}
const pen = { R, C, E, P, L, Q, rnd, at, glowAt, unit, use(to: CanvasRenderingContext2D) { g = to; }, get g() { return g; } }; // para el mapa
return { WORLDS, house, lantern, pen, scene: Object.assign(scene, {
  front(to: CanvasRenderingContext2D, world: World, w: number, h: number, t: number) { g = to; world.front?.(w, h, t); },
  glow(to: CanvasRenderingContext2D, x: number, y: number, r: number, c: string) { g = to; glowAt(x, y, r, c); },
}) };
})();
/** Cómo se siente una casa: según su número y si le llega luz. */
export const moodOf = (state: string, lit: boolean): Mood => state === 'over' ? 'shock' : state === 'ok' || (!state && lit) ? 'happy' : lit ? 'sad' : 'scared';
export const worldAt = (area: number) => WORLDS[area % WORLDS.length];
export const worldName = (area: number) => worldAt(area).name + (area >= WORLDS.length ? ` ${Math.floor(area / WORLDS.length) + 1}` : '');
/** Colores de la interfaz que salen de cada mundo. */
export const skin = (t: World) => ({ night: t.page, street: t.id === 'clasico' ? '#223357' : mix(t.page, '#ffffff', .13), card: mix(t.page, '#ffffff', .07), off: mix(t.page, '#ffffff', .05),
  soft: mix(t.page, '#ffffff', .72), dim: mix(t.page, '#ffffff', .5), lamp: t.accent, litbg: mix(t.page, t.accent, .36), litink: mix(t.accent, '#ffffff', .65) });

export function fit(c: HTMLCanvasElement, w: number, h: number) {
  const r = Math.min(devicePixelRatio || 1, 3);
  c.width = Math.round(w * r); c.height = Math.round(h * r); c.style.width = w + 'px'; c.style.height = h + 'px';
  const g = c.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0); return g;
}
