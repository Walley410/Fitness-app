-- Fitness app backup schema. Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once.

-- All app data lives in one table: one row per exercise, block, workout, weigh-in, photo or food day.
create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,              -- "<kind>:<item id>"
  kind text not null,
  data jsonb not null,
  updated_at bigint not null,    -- ms since epoch, set by the phone (last write wins)
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists records_user_synced on public.records (user_id, synced_at);

create or replace function public.records_set_synced_at() returns trigger
language plpgsql as $$ begin new.synced_at = clock_timestamp(); return new; end $$;
drop trigger if exists records_synced on public.records;
create trigger records_synced before insert or update on public.records
  for each row execute function public.records_set_synced_at();

alter table public.records enable row level security;
drop policy if exists "records: own rows" on public.records;
create policy "records: own rows" on public.records for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.records to authenticated;

-- Secret key the Apple Health Shortcut uses to post data without signing in.
create table if not exists public.import_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.import_tokens enable row level security;
drop policy if exists "import_tokens: own rows" on public.import_tokens;
create policy "import_tokens: own rows" on public.import_tokens for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, delete on public.import_tokens to authenticated;

-- Called by the Shortcut: POST /rest/v1/rpc/import_health. Values are text so
-- "2,150 kcal" or "184.6 lb" from Shortcuts still work; blanks are skipped.
create or replace function public.import_health(
  p_token text, p_date text,
  p_calories text default null, p_protein text default null,
  p_carbs text default null, p_fat text default null, p_weight text default null
) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
  d date;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  cal numeric; pro numeric; carb numeric; fat numeric; wt numeric;
begin
  select user_id into uid from import_tokens where token = p_token;
  if uid is null then raise exception 'invalid token'; end if;
  d := left(trim(p_date), 10)::date;
  cal  := nullif(regexp_replace(coalesce(p_calories, ''), '[^0-9.]', '', 'g'), '')::numeric;
  pro  := nullif(regexp_replace(coalesce(p_protein, ''),  '[^0-9.]', '', 'g'), '')::numeric;
  carb := nullif(regexp_replace(coalesce(p_carbs, ''),    '[^0-9.]', '', 'g'), '')::numeric;
  fat  := nullif(regexp_replace(coalesce(p_fat, ''),      '[^0-9.]', '', 'g'), '')::numeric;
  wt   := nullif(regexp_replace(coalesce(p_weight, ''),   '[^0-9.]', '', 'g'), '')::numeric;

  if cal is not null and cal > 0 then
    insert into records (user_id, id, kind, data, updated_at, deleted)
    values (uid, 'nutrition:nut-' || d, 'nutrition', jsonb_build_object(
      'id', 'nut-' || d, 'date', d::text, 'calories', round(cal),
      'protein', round(coalesce(pro, 0)), 'carbs', round(coalesce(carb, 0)), 'fat', round(coalesce(fat, 0)),
      'source', 'apple-health'), now_ms, false)
    on conflict (user_id, id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted = false;
  end if;

  if wt is not null and wt > 0 then
    insert into records (user_id, id, kind, data, updated_at, deleted)
    values (uid, 'weight:bw-' || d, 'weight', jsonb_build_object(
      'id', 'bw-' || d, 'date', d::text, 'weight', round(wt, 1), 'source', 'apple-health'), now_ms, false)
    on conflict (user_id, id) do update set data = excluded.data, updated_at = excluded.updated_at, deleted = false;
  end if;

  return 'ok';
end $$;
revoke all on function public.import_health(text, text, text, text, text, text, text) from public;
grant execute on function public.import_health(text, text, text, text, text, text, text) to anon, authenticated;

-- Private bucket for progress photos, one folder per user.
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
on conflict (id) do nothing;
drop policy if exists "photos: own folder" on storage.objects;
create policy "photos: own folder" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
