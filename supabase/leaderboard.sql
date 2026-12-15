-- DEADLANE / guest leaderboard, v1. Run this entire file once in Supabase SQL Editor.
-- Re-running the same file safely keeps all scores. Leave deadlane_private out of Exposed schemas.
begin;

create schema if not exists deadlane_private;
revoke all on schema deadlane_private from public, anon, authenticated;
grant usage on schema deadlane_private to anon, authenticated;

create table if not exists deadlane_private.bests (
  player_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  wave integer not null,
  score integer not null,
  kills integer not null,
  seconds integer not null,
  reached_at timestamptz not null default now(),
  constraint valid_name check (
    char_length(nickname) between 2 and 16 and
    nickname collate "C" ~ '^[A-Za-zА-Яа-яЁё0-9_. -]+$' and
    nickname collate "C" ~ '[A-Za-zА-Яа-яЁё0-9]'
  ),
  constraint valid_duration check (seconds between 1 and 604800),
  constraint valid_wave check (wave between 1 and 1 + seconds / 8),
  constraint valid_kills check (kills between 0 and 360 + seconds * 8),
  constraint valid_score check (
    score % 5 = 0 and
    score between (wave::bigint-1)*1000 + kills::bigint*20
              and (wave::bigint-1)*1000 + kills::bigint*70 + (seconds::bigint+20)*250
  )
);
alter table deadlane_private.bests enable row level security;
revoke all on deadlane_private.bests from public, anon, authenticated;
create index if not exists deadlane_best_order
  on deadlane_private.bests (wave desc, score desc, reached_at, player_id);

-- Only the private routines run with the owner's rights. Never return user IDs or session data.
create or replace function deadlane_private.board()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with standings as (
    select row_number() over (order by wave desc, score desc, reached_at, player_id) as place,
           nickname, wave, score, kills, seconds,
           coalesce(player_id = (select auth.uid()), false) as mine
    from deadlane_private.bests
  ), me as (select place from standings where mine)
  select jsonb_build_object(
    'top', coalesce(jsonb_agg(to_jsonb(s) order by place) filter (where place<=50), '[]'::jsonb),
    'self', (select to_jsonb(m) from standings m where m.mine),
    'ahead', (select to_jsonb(a) from standings a where a.place=(select place-1 from me))
  )
  from standings s where place<=50;
$$;

create or replace function deadlane_private.submit(
  p_nickname text, p_wave integer, p_score integer, p_kills integer, p_seconds integer
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  player uuid := auth.uid();
  display_name text := btrim(p_nickname);
begin
  if player is null then
    raise exception 'Sign in to post a score' using errcode='42501';
  end if;
  -- Reject invalid inputs even if this player already has a better score.
  insert into deadlane_private.bests as old (player_id, nickname, wave, score, kills, seconds)
  values (player, display_name, p_wave, p_score, p_kills, p_seconds)
  on conflict (player_id) do update
    set nickname=excluded.nickname, wave=excluded.wave, score=excluded.score,
        kills=excluded.kills, seconds=excluded.seconds, reached_at=now()
    where (excluded.wave, excluded.score) > (old.wave, old.score);
  -- A rename must not replace the record or reset the tie breaker.
  update deadlane_private.bests set nickname=display_name
  where player_id=player and nickname is distinct from display_name;
  return deadlane_private.board();
end;
$$;

create or replace function public.deadlane_board()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select deadlane_private.board() $$;

create or replace function public.deadlane_submit(
  p_nickname text, p_wave integer, p_score integer, p_kills integer, p_seconds integer
) returns jsonb language sql volatile security invoker set search_path = ''
as $$ select deadlane_private.submit(p_nickname,p_wave,p_score,p_kills,p_seconds) $$;

revoke all on function deadlane_private.board(), public.deadlane_board()
  from public, anon, authenticated;
revoke all on function deadlane_private.submit(text,integer,integer,integer,integer),
  public.deadlane_submit(text,integer,integer,integer,integer)
  from public, anon, authenticated;
grant execute on function deadlane_private.board(), public.deadlane_board()
  to anon, authenticated;
grant execute on function deadlane_private.submit(text,integer,integer,integer,integer),
  public.deadlane_submit(text,integer,integer,integer,integer)
  to authenticated;
notify pgrst, 'reload schema';
commit;

-- When this returns true, the installation succeeded.
select public.deadlane_board() ? 'top' as leaderboard_ready;
