-- Already applied to the Supabase project. Kept here for reference / new environments.
create table public.question_bank (
  id bigint generated always as identity primary key,
  company_type text not null check (company_type in ('any','startup','midsize','mnc_product','it_services')),
  round text not null check (round in ('intro','resume','dsa','fundamentals','design','behavioral','domain')),
  role text not null default 'any',
  level text not null default 'any',
  difficulty text,
  question text not null,
  probes text,
  source text,
  created_at timestamptz not null default now()
);
create index question_bank_lookup on public.question_bank (company_type, round);
alter table public.question_bank enable row level security;
create policy "question bank is readable by everyone" on public.question_bank for select to anon, authenticated using (true);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile select" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own profile insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "own profile update" on public.profiles for update to authenticated using ((select auth.uid()) = id);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  role text not null,
  level text not null,
  company_type text not null,
  job_description text,
  resume_path text,
  resume_profile jsonb,
  transcript jsonb not null default '[]'::jsonb,
  proctoring jsonb,
  report jsonb,
  interview_score int,
  resume_score int,
  integrity_score int,
  verdict text,
  duration_seconds int,
  status text not null default 'in_progress' check (status in ('in_progress','completed','abandoned'))
);
create index interviews_user_created on public.interviews (user_id, created_at desc);
alter table public.interviews enable row level security;
create policy "own interviews select" on public.interviews for select to authenticated using ((select auth.uid()) = user_id);
create policy "own interviews insert" on public.interviews for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own interviews update" on public.interviews for update to authenticated using ((select auth.uid()) = user_id);
create policy "own interviews delete" on public.interviews for delete to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public) values ('resumes', 'resumes', false) on conflict (id) do nothing;
create policy "own resume files select" on storage.objects for select to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own resume files insert" on storage.objects for insert to authenticated with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own resume files delete" on storage.objects for delete to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
