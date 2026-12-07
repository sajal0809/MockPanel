-- New Supabase projects don't auto-grant table privileges to the Data API roles; RLS policies still apply on top.
grant usage on schema public to anon, authenticated;
grant select on public.question_bank to anon, authenticated;
grant select, insert, update, delete on public.interviews to authenticated;
grant select, insert, update on public.profiles to authenticated;
revoke truncate on public.interviews, public.profiles, public.question_bank from anon, authenticated;
