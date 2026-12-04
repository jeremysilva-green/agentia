-- Lock private profile data away from the public API.
--
-- Before this migration, anyone holding the public anon key (which ships in
-- every page) could read, through the Supabase REST API:
--   * agent_profiles: ruc, address, sifen_* billing codes and the (legacy,
--     empty) payment columns of every active agent;
--   * profiles: ci and phone of every user, affiliates included.
-- RLS controls which ROWS are visible, not which COLUMNS, so the fix is
-- column-level privileges plus a narrower row policy on profiles.
--
-- After this migration:
--   * anon/authenticated can only SELECT the listed public columns. A
--     `select *` from a user client on either table now fails with
--     "permission denied", on purpose. The app reads private columns (own
--     RUC, CI, address, SIFEN) server-side with the service role, after
--     checking the logged-in user owns the row.
--   * profiles rows are visible to: everyone for agents (their name, phone
--     and avatar are public by design, e.g. the WhatsApp button); the user
--     themself; and an agent for the affiliates promoting that agent's
--     properties (leads CRM). Other affiliates' rows are no longer public.
--   * INSERT/UPDATE privileges are unchanged (agents still save their own
--     RUC/CI from the profile form); security-definer functions and the
--     service role are unaffected.
--   * Columns added to these tables later are NOT readable by anon /
--     authenticated until explicitly granted here.
--
-- Run only AFTER the matching code is deployed (explicit public column
-- lists + service-role reads of private columns), or /agentes breaks.

begin;

-- agent_profiles -------------------------------------------------------------
revoke select on public.agent_profiles from anon, authenticated;
grant select (
  id, slug, bio, city, cover_image_url, brand_name, logo_url, is_active, created_at, updated_at
) on public.agent_profiles to anon, authenticated;

-- profiles: columns ----------------------------------------------------------
-- Not granted: ci (cédula), profile_photo_reminder_sent_at (internal).
revoke select on public.profiles from anon, authenticated;
grant select (
  id, role, username, alias, full_name, phone, avatar_url, qr_url, terms_accepted_at, created_at, updated_at
) on public.profiles to anon, authenticated;

-- profiles: rows -------------------------------------------------------------
-- Security definer so the check can read affiliate_links / affiliate_catalogs /
-- properties regardless of their own RLS, without exposing those rows.
create or replace function public.profile_is_my_affiliate(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    exists (
      select 1
      from public.affiliate_links al
      join public.properties p on p.id = al.property_id
      where al.user_id = target and p.agent_id = auth.uid()
    )
    or exists (
      select 1 from public.affiliate_catalogs ac
      where ac.user_id = target and ac.agent_id = auth.uid()
    )
  );
$$;

revoke all on function public.profile_is_my_affiliate(uuid) from public;
grant execute on function public.profile_is_my_affiliate(uuid) to anon, authenticated;

drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_agents_self_or_my_affiliates" on public.profiles
  for select using (
    role = 'agent'
    or id = auth.uid()
    or public.profile_is_my_affiliate(id)
  );

commit;
