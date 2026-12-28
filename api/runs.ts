// POST /api/runs: guarda partidas de prueba. Es público y anónimo, así que valida todo y limita el volumen.
// No hay lectura pública: los datos se consultan con `npm run report`.

export type Row = {
  id: string; player: string; tester: string | null; level: string; started_at: string;
  seconds: number; taps: number; undos: number; hints: number; conflicts: number; resets: number; won: boolean; version: string;
};
const MAX_BYTES = 24_000, MAX_RUNS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LEVEL = /^(T[1-8]|espejo|[1-9]\d{0,5}|\d{4}-\d{2}-\d{2})$/;
const NAME = /^[\p{L}\p{N} _-]{1,24}$/u;

// Devuelve null si el envío no cuadra. Una partida rara se descarta sola: antes tiraba las otras 49 de la tanda.
export function clean(body: unknown): Row[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { player, tester, version, runs } = body as Record<string, unknown>;
  if (typeof player !== 'string' || !UUID.test(player)) return null;
  if (tester != null && (typeof tester !== 'string' || !NAME.test(tester))) return null;
  if (typeof version !== 'string' || !/^[\w.]{1,12}$/.test(version)) return null;
  if (!Array.isArray(runs) || !runs.length || runs.length > MAX_RUNS) return null;
  const out = new Map<string, Row>();
  for (const r of runs) { const row = cleanRun(r, player, (tester as string) ?? null, version); if (row) out.set(row.id, row); }
  if (out.size < runs.length) console.warn('runs: descartadas', runs.length - out.size, 'de', runs.length); // solo cantidades
  return out.size ? [...out.values()] : null;
}

function cleanRun(value: unknown, player: string, tester: string | null, version: string): Row | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || !UUID.test(r.id) || typeof r.level !== 'string' || !LEVEL.test(r.level) || typeof r.won !== 'boolean') return null;
  const at = typeof r.start === 'string' && r.start.length <= 30 ? Date.parse(r.start) : NaN;
  if (!(at > Date.UTC(2026, 0) && at < Date.UTC(2100, 0))) return null;
  const n: Record<string, number> = {};
  for (const k of ['seconds', 'taps', 'undos', 'hints', 'conflicts', 'resets']) {
    const v = r[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 1_000_000) return null;
    n[k] = v;
  }
  return { id: r.id, player, tester, level: r.level, started_at: new Date(at).toISOString(), won: r.won, version, ...n } as Row;
}

// Un solo parámetro JSON. Reenviar es seguro: actualiza la misma partida, solo si es del mismo jugador y no retrocede.
export const SAVE = `
insert into runs (id, player, tester, level, started_at, seconds, taps, undos, hints, conflicts, resets, won, version)
select r.id, r.player, r.tester, r.level, r.started_at, r.seconds, r.taps, r.undos, r.hints, r.conflicts, r.resets, r.won, r.version
from jsonb_to_recordset($1::jsonb) as r(id uuid, player uuid, tester text, level text, started_at timestamptz,
  seconds int, taps int, undos int, hints int, conflicts int, resets int, won boolean, version text)
where (select count(*) from runs) < 200000
  and (select count(*) from runs x where x.player = r.player) < 3000
on conflict (id) do update set seconds = excluded.seconds, taps = excluded.taps, undos = excluded.undos, hints = excluded.hints,
  conflicts = excluded.conflicts, resets = excluded.resets, won = excluded.won, updated_at = now()
where runs.player = excluded.player and excluded.seconds >= runs.seconds and excluded.taps >= runs.taps and (excluded.won or not runs.won)`;

export type Query = (text: string, params: unknown[]) => Promise<unknown>;
const APP = 'https://localhost'; // origen de la app Android (Capacitor)
const fromApp = (req: Request) => req.headers.get('origin') === APP;
const cors = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };

export async function handle(req: Request, query: Query): Promise<Response> {
  const reply = (status: number, ok: boolean) => Response.json({ ok }, { status, headers: { 'Cache-Control': 'no-store', ...(fromApp(req) ? cors : {}) } });
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && !fromApp(req)) return reply(403, false);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return reply(413, false);
  const text = await req.text();
  if (text.length > MAX_BYTES) return reply(413, false);
  let rows: Row[] | null = null;
  try { rows = clean(JSON.parse(text)); } catch { /* JSON inválido */ }
  if (!rows) return reply(400, false);
  try { await query(SAVE, [JSON.stringify(rows)]); } catch (e) {
    console.error('runs: fallo al guardar', e instanceof Error ? e.name : 'desconocido'); // sin datos ni conexión en el log
    return reply(503, false);
  }
  return reply(200, true);
}

export async function POST(req: Request): Promise<Response> {
  const url = process.env.DATABASE_URL;
  if (!url) return handle(req, () => Promise.reject(new Error('sin base de datos')));
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  return handle(req, (text, params) => sql.query(text, params));
}

export function OPTIONS(req: Request): Response {
  return new Response(null, { status: fromApp(req) ? 204 : 403, headers: fromApp(req) ? cors : {} });
}
