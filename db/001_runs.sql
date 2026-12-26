create table if not exists runs (
  id uuid primary key,
  player uuid not null,
  tester text check (char_length(tester) <= 24),
  level text not null check (char_length(level) <= 12),
  started_at timestamptz not null,
  seconds int not null check (seconds >= 0),
  taps int not null check (taps >= 0),
  undos int not null check (undos >= 0),
  hints int not null check (hints >= 0),
  conflicts int not null check (conflicts >= 0),
  resets int not null check (resets >= 0),
  won boolean not null,
  version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists runs_player on runs (player);
