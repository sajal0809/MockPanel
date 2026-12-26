-- Anonymous usage events, one-question feedback, and daily usage limits.
-- The tables are not readable or writable directly from the browser; the app only calls the functions below.

create table public.usage_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id text not null check (length(visitor_id) between 8 and 64),
  event text not null check (event in ('visit', 'start', 'finish')),
  is_user boolean not null default false
);
create index usage_events_created_idx on public.usage_events (created_at);
create index usage_events_visitor_idx on public.usage_events (visitor_id);

create table public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id text not null check (length(visitor_id) between 8 and 64),
  rating smallint not null check (rating between 1 and 5),
  comment text check (length(comment) <= 1000),
  interview_score smallint
);

-- Edit this single row in the Supabase table editor to change the limits.
create table public.usage_limits (
  id boolean primary key default true check (id),
  site_daily int not null default 30,
  guest_daily int not null default 2,
  user_daily int not null default 5
);
insert into public.usage_limits default values;

create table public.daily_usage (
  day date not null,
  key text not null, -- 'site', 'guest:<visitor id>' or 'user:<user id>'
  count int not null default 0,
  primary key (day, key)
);

alter table public.usage_events enable row level security;
alter table public.feedback enable row level security;
alter table public.usage_limits enable row level security;
alter table public.daily_usage enable row level security;
revoke all on public.usage_events, public.feedback, public.usage_limits, public.daily_usage from anon, authenticated;

create or replace function public.ist_today() returns date language sql stable
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.log_event(p_visitor text, p_event text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into usage_events (visitor_id, event, is_user) values (p_visitor, p_event, auth.uid() is not null);
end $$;

create or replace function public.submit_feedback(p_visitor text, p_rating int, p_comment text, p_score int)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into feedback (visitor_id, rating, comment, interview_score)
  values (p_visitor, p_rating, nullif(left(trim(coalesce(p_comment, '')), 1000), ''), p_score);
end $$;

-- What's left today, without using anything.
create or replace function public.usage_status(p_visitor text)
returns json language plpgsql security definer set search_path = public
as $$
declare
  l usage_limits;
  k text := case when auth.uid() is not null then 'user:' || auth.uid() else 'guest:' || p_visitor end;
  per int;
  site_used int;
  mine int;
begin
  select * into l from usage_limits limit 1;
  per := case when auth.uid() is not null then l.user_daily else l.guest_daily end;
  select coalesce((select count from daily_usage where day = ist_today() and key = 'site'), 0) into site_used;
  select coalesce((select count from daily_usage where day = ist_today() and key = k), 0) into mine;
  return json_build_object(
    'ok', site_used < l.site_daily and mine < per,
    'reason', case when site_used >= l.site_daily then 'site' when mine >= per then 'personal' else null end,
    'siteLeft', greatest(0, l.site_daily - site_used),
    'mineLeft', greatest(0, per - mine),
    'siteDaily', l.site_daily,
    'perDaily', per
  );
end $$;

-- Uses one interview from today's limits, if any are left. Counted atomically.
create or replace function public.claim_interview(p_visitor text)
returns json language plpgsql security definer set search_path = public
as $$
declare
  s json;
  k text := case when auth.uid() is not null then 'user:' || auth.uid() else 'guest:' || p_visitor end;
begin
  perform pg_advisory_xact_lock(hashtext('claim_interview'));
  s := usage_status(p_visitor);
  if not (s->>'ok')::boolean then return s; end if;
  insert into daily_usage (day, key, count) values (ist_today(), 'site', 1)
    on conflict (day, key) do update set count = daily_usage.count + 1;
  insert into daily_usage (day, key, count) values (ist_today(), k, 1)
    on conflict (day, key) do update set count = daily_usage.count + 1;
  -- this claim succeeded; the counts show what is left after it
  return (usage_status(p_visitor)::jsonb || '{"ok": true, "reason": null}'::jsonb)::json;
end $$;

revoke all on function public.log_event(text, text), public.submit_feedback(text, int, text, int), public.usage_status(text), public.claim_interview(text) from public;
grant execute on function public.log_event(text, text), public.submit_feedback(text, int, text, int), public.usage_status(text), public.claim_interview(text) to anon, authenticated;

-- Day-by-day numbers for you (open in the SQL editor: select * from usage_daily_stats;)
create or replace view public.usage_daily_stats with (security_invoker = true) as
with v as (
  select visitor_id, (created_at at time zone 'Asia/Kolkata')::date as day, event from usage_events
),
first_seen as (select visitor_id, min(day) as first_day from v group by visitor_id)
select
  v.day,
  count(distinct v.visitor_id) filter (where v.event = 'visit') as visitors,
  count(*) filter (where v.event = 'start') as started,
  count(*) filter (where v.event = 'finish') as finished,
  count(distinct v.visitor_id) filter (where f.first_day < v.day) as returning_visitors
from v join first_seen f using (visitor_id)
group by v.day
order by v.day desc;
revoke all on public.usage_daily_stats from anon, authenticated;
