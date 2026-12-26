// Dibujo de casas y faroles.
const WALLS = ['#d9694a', '#3f9c93', '#dda13b', '#c95f7d', '#6f86c9', '#7ba05b'];
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };
export const box = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

export function house(g: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, glow: number, label = '', state = '') {
  const wall = WALLS[seed % WALLS.length];
  g.fillStyle = mix('#33415f', wall, 0.35 + 0.65 * glow);
  box(g, x + s * .12, y + s * .34, s * .76, s * .58, s * .05); g.fill();
  g.fillStyle = mix('#1b2540', '#7d3427', 0.3 + 0.7 * glow);
  g.beginPath(); g.moveTo(x + s * .04, y + s * .4); g.lineTo(x + s * .24, y + s * .1); g.lineTo(x + s * .76, y + s * .1); g.lineTo(x + s * .96, y + s * .4); g.closePath(); g.fill();
  if (!label) {
    for (const k of [.22, .57]) { g.fillStyle = mix('#141d33', '#ffe08a', glow); box(g, x + s * k, y + s * .52, s * .21, s * .24, s * .03); g.fill(); }
    return;
  }
  g.fillStyle = state === 'over' ? '#b3261e' : state === 'ok' ? '#ffe08a' : '#0f182c';
  box(g, x + s * .29, y + s * .43, s * .42, s * .43, s * .09); g.fill();
  if (state === 'over') { g.strokeStyle = '#fff'; g.lineWidth = s * .035; g.stroke(); }
  g.fillStyle = state === 'ok' ? '#5a3a08' : '#fff';
  g.font = `700 ${s * .37}px "Trebuchet MS",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, x + s * .5, y + s * .665);
}

export function lantern(g: CanvasRenderingContext2D, x: number, y: number, s: number, pop: number, bad: boolean) {
  g.save(); g.translate(x + s / 2, y + s / 2); g.scale(pop, pop);
  g.strokeStyle = '#30200c'; g.lineWidth = s * .07; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, s * .12); g.lineTo(0, s * .36); g.moveTo(-s * .13, s * .36); g.lineTo(s * .13, s * .36); g.stroke();
  g.fillStyle = bad ? '#ff6a55' : '#fffbe6';
  g.beginPath(); g.moveTo(-s * .2, -s * .2); g.lineTo(s * .2, -s * .2); g.lineTo(s * .12, s * .14); g.lineTo(-s * .12, s * .14); g.closePath(); g.fill();
  g.lineWidth = s * .05; g.stroke();
  g.fillStyle = '#30200c'; g.beginPath(); g.moveTo(-s * .25, -s * .2); g.lineTo(0, -s * .38); g.lineTo(s * .25, -s * .2); g.closePath(); g.fill();
  if (bad) { g.strokeStyle = '#30200c'; g.lineWidth = s * .05; g.beginPath(); g.moveTo(0, -s * .13); g.lineTo(0, 0); g.moveTo(0, s * .07); g.lineTo(0, s * .072); g.stroke(); }
  g.restore();
}

export function fit(c: HTMLCanvasElement, w: number, h: number) {
  const r = Math.min(devicePixelRatio || 1, 3);
  c.width = Math.round(w * r); c.height = Math.round(h * r); c.style.width = w + 'px'; c.style.height = h + 'px';
  const g = c.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0); return g;
}
