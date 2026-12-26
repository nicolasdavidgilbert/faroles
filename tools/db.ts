// Uso: node tools/db.ts migrate | report. Necesita DATABASE_URL en el entorno; nunca la muestra.
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

export const REPORTS: Record<string, string> = {
  'Por jugador': `select coalesce(max(tester), left(player::text, 8)) as jugador, count(*)::int as partidas, count(*) filter (where won)::int as ganadas,
    coalesce(max(level::int) filter (where won and level ~ '^[0-9]+$'), 0) as nivel_max, bool_or(level = 'T7' and won) as tutorial_completo,
    round(sum(seconds) / 60.0, 1)::float as minutos, count(distinct started_at::date)::int as dias, sum(hints)::int as pistas
    from runs group by player order by minutos desc`,
  'Por nivel': `select level as nivel, count(distinct player)::int as jugadores, count(*)::int as partidas, round(100.0 * count(*) filter (where won) / count(*))::int as pct_ganadas,
    percentile_cont(0.5) within group (order by seconds) filter (where won) as seg_mediana, round(avg(taps), 1)::float as toques,
    round(avg(hints), 1)::float as pistas, round(avg(conflicts), 1)::float as conflictos, round(avg(resets), 1)::float as reinicios
    from runs group by level order by case when level like 'T%' then 0 when level ~ '^[0-9]+$' then 1 else 2 end,
    case when level ~ '^[0-9]+$' then level::int end, level`,
  'Dónde lo dejaron': `select distinct on (player) coalesce(tester, left(player::text, 8)) as jugador, level as ultimo_nivel, won as ganado, seconds as segundos, started_at as cuando
    from runs order by player, started_at desc`,
};
if (import.meta.main) {
  if (!process.env.DATABASE_URL) { console.error('Falta DATABASE_URL en el entorno.'); process.exit(1); }
  const sql = neon(process.env.DATABASE_URL);
  if (process.argv[2] === 'migrate') {
    const file = readFileSync(new URL('../db/001_runs.sql', import.meta.url), 'utf8');
    for (const q of file.split(';').map(x => x.trim()).filter(Boolean)) await sql.query(q);
    console.log('Tabla lista.');
  } else if (process.argv[2] === 'report') {
    for (const [name, q] of Object.entries(REPORTS)) { console.log('\n' + name); console.table(await sql.query(q)); }
  } else console.error('Uso: migrate | report');
}
