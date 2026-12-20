-- 0080: an honest, bot-filtered sign-up funnel.
--
-- A scripted burst on 2026-12-17 (10 visits, 82 composer_open events in minutes,
-- up to 22 in 3 seconds) inflated the Command Centre, and nothing said whether
-- anyone who opened sign-in finished it. Four new event kinds (web/src/api/funnel.ts):
--
--   human              once per visit, on the first real interaction (pointerdown,
--                      keydown, or a scroll that moved the page) at least ~1 s after
--                      load. Never sent by page load itself. No meta.
--   sign_in_started    Continue with Google pressed, or the email form submitted.
--                      meta.method is kept only as the strict enum 'google' | 'email';
--                      anything else is dropped and the event kept without meta.
--   sign_in_completed  once per visit, when a signed-in viewer appears after the
--                      sign-in dialog was opened / a sign-in started in this visit, or
--                      after an OAuth or email-link return. No meta.
--   guest_post_submit  a signed-out visitor pressed Post in the composer (#368). No meta.
--
-- record_event is 0079's function verbatim plus those kinds and the
-- sign_in_started method enum. The 0054 CHECK constraint on
-- private.analytics_event.kind is widened to match (it still listed only the
-- original fifteen kinds).
--
-- public.admin_signup_funnel(p_days) is new: platform admins only (same guard as
-- admin_command_centre, 0054). It counts DISTINCT visits that sent 'human' in the
-- window and, of those, the ones that also sent composer_open, guest_post_submit,
-- auth_open, sign_in_started and sign_in_completed. Only human visits count.
-- It reads raw events, which the nightly rollup keeps for 30 days, so the window
-- is clamped to 1-30 days.
--
-- Rollback: supabase/rollback/0080_down.sql.

-- ================================================================ kind check

do $kind$
declare r record;
begin
  -- The 0054 check was declared inline, so find it by what it checks rather than by name.
  for r in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'private.analytics_event'::regclass
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) like '%kind%'
       and pg_get_constraintdef(c.oid) like '%page_view%'
  loop
    execute format('alter table private.analytics_event drop constraint %I', r.conname);
  end loop;
end
$kind$;

alter table private.analytics_event add constraint analytics_event_kind_check check (kind in (
  'page_view', 'share_unfurl',
  'search_open', 'search_click', 'search_empty',
  'claim_open', 'claim_board_picked', 'claim_auth_prompt', 'claim_verify_started', 'claim_verify_failed',
  'composer_open', 'similar_post_click', 'share_click',
  'auth_open', 'auth_link_expired',
  'human', 'sign_in_started', 'sign_in_completed', 'guest_post_submit'
));

-- ================================================================ record_event

create or replace function public.record_event(
  p_visit_id      uuid,
  p_kind          text,
  p_path          text default null,
  p_board_id      uuid default null,
  p_hub_id        uuid default null,
  p_referrer_host text default null,
  p_meta          jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
set lock_timeout = '250ms'
as $$
declare
  v_uid   uuid := auth.uid();
  v_kind  text := btrim(coalesce(p_kind, ''));
  v_path  text := left(nullif(btrim(coalesce(p_path, '')), ''), 200);
  v_ref   text := lower(left(nullif(btrim(coalesce(p_referrer_host, '')), ''), 120));
  v_in    jsonb := coalesce(p_meta, '{}'::jsonb);
  v_meta  jsonb := '{}'::jsonb;
  v_q     text;
  v_trig  text;
  v_enum  text;
  v_board uuid := null;
  v_hub   uuid := null;
  v_now   timestamptz;
begin
  if p_visit_id is null then
    return;
  end if;

  -- Exclude staff routes and internal/test accounts before touching the rate-limit lock.
  if v_path is not null and (v_path = '/admin' or v_path like '/admin/%') then
    return;
  end if;

  if v_uid is not null and private.is_excluded_analytics_user(v_uid) then
    return;
  end if;

  if v_kind not in (
    'page_view', 'share_unfurl',
    'search_open', 'search_click', 'search_empty',
    'claim_open', 'claim_board_picked', 'claim_auth_prompt', 'claim_verify_started', 'claim_verify_failed',
    'composer_open', 'similar_post_click', 'share_click',
    'auth_open', 'auth_link_expired',
    'human', 'sign_in_started', 'sign_in_completed', 'guest_post_submit'
  ) then
    return;
  end if;

  -- Oversized or non-object payloads are dropped outright (cheap flood guard).
  if jsonb_typeof(v_in) <> 'object' or octet_length(v_in::text) > 512 then
    return;
  end if;

  -- Meta whitelist: only q (search_empty, search_click) and trigger (auth_open) are kept, clamped;
  -- method (claim_verify_started, sign_in_started) and reason (claim_verify_failed) only as
  -- strict enums. Every other key is stripped; human, sign_in_completed and
  -- guest_post_submit carry no meta at all.
  if v_kind = 'search_empty' then
    v_q := left(regexp_replace(btrim(coalesce(v_in->>'q', '')), '\s+', ' ', 'g'), 60);
    if char_length(v_q) < 3 or private.analytics_term_is_personal(v_q) then
      return;
    end if;
    v_meta := jsonb_build_object('q', v_q);
  elsif v_kind = 'search_click' then
    -- The click always counts; its q is kept only when it passes the same rules.
    v_q := left(regexp_replace(btrim(coalesce(v_in->>'q', '')), '\s+', ' ', 'g'), 60);
    if char_length(v_q) >= 3 and not private.analytics_term_is_personal(v_q) then
      v_meta := jsonb_build_object('q', v_q);
    end if;
  elsif v_kind = 'auth_open' then
    v_trig := left(nullif(btrim(coalesce(v_in->>'trigger', '')), ''), 40);
    if v_trig is not null then
      v_meta := jsonb_build_object('trigger', v_trig);
    end if;
  elsif v_kind = 'claim_verify_started' then
    v_enum := case when jsonb_typeof(v_in->'method') = 'string'
                   then private.analytics_claim_method(v_in->>'method') end;
    if v_enum is not null then
      v_meta := jsonb_build_object('method', v_enum);
    end if;
  elsif v_kind = 'sign_in_started' then
    v_enum := case when jsonb_typeof(v_in->'method') = 'string'
                   and v_in->>'method' in ('google', 'email')
                   then v_in->>'method' end;
    if v_enum is not null then
      v_meta := jsonb_build_object('method', v_enum);
    end if;
  elsif v_kind = 'claim_verify_failed' then
    v_enum := private.analytics_claim_fail_reason(
                case when jsonb_typeof(v_in->'reason') = 'string' then v_in->>'reason' end);
    v_meta := jsonb_build_object('reason', v_enum);
  end if;

  -- Strip any path/query/scheme if a caller accidentally passed more than a hostname.
  v_ref := regexp_replace(v_ref, '^https?://', '');
  v_ref := regexp_replace(v_ref, '/.*$', '');
  v_ref := regexp_replace(v_ref, '^www\.', '');
  if v_ref = '' or v_ref in ('publisense.app', 'v2.publisense.app', 'localhost') or v_ref !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    v_ref := null;
  end if;

  begin
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('publisense:analytics:record_event:rate-limit', 0)
    );
  exception when lock_not_available then
    return;
  end;
  v_now := pg_catalog.clock_timestamp();

  if v_kind <> 'share_unfurl' then
    if (select count(*) from private.analytics_event where visit_id = p_visit_id and at > v_now - interval '1 minute') >= 60 then
      return;
    end if;
    if (select count(*) from private.analytics_event where visit_id = p_visit_id and at > v_now - interval '5 minutes') >= 120 then
      return;
    end if;
  end if;
  if (select count(*) from private.analytics_event where at > v_now - interval '1 minute') >= 600 then
    return;
  end if;

  if p_board_id is not null and exists (select 1 from public.board where id = p_board_id and status = 'live') then
    v_board := p_board_id;
  end if;
  if p_hub_id is not null and exists (select 1 from public.hub where id = p_hub_id and status = 'live') then
    v_hub := p_hub_id;
  end if;

  insert into private.analytics_event (visit_id, kind, board_id, hub_id, path, referrer_host, meta, at)
  values (p_visit_id, v_kind, v_board, v_hub, v_path, v_ref, v_meta, v_now);
end
$$;


revoke all on function public.record_event(uuid, text, text, uuid, uuid, text, jsonb) from public;
grant execute on function public.record_event(uuid, text, text, uuid, uuid, text, jsonb) to anon, authenticated, service_role;


-- ================================================================ admin funnel

create or replace function public.admin_signup_funnel(p_days integer default 7) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_days  integer := least(greatest(coalesce(p_days, 7), 1), 30);
  v_since timestamptz;
  v_out   jsonb;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'sign_in');
  end if;
  if not private.is_platform_admin(auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'not_allowed');
  end if;

  v_since := date_trunc('day', now() - make_interval(days => v_days - 1));

  with ev as (
    select e.visit_id, e.kind, e.meta
      from private.analytics_event e
     where e.at >= v_since
  ),
  human as (
    select distinct visit_id from ev where kind = 'human'
  ),
  hev as (
    select ev.* from ev join human h using (visit_id)
  )
  select jsonb_build_object(
    'ok',                     true,
    'days',                   v_days,
    'since',                  v_since,
    'generated_at',           now(),
    -- every visit that sent anything, for contrast with the human ones
    'all_visits',             (select count(distinct visit_id)::int from ev),
    'human_visits',           (select count(*)::int from human),
    'composer_open',          (select count(distinct visit_id)::int from hev where kind = 'composer_open'),
    'guest_post_submit',      (select count(distinct visit_id)::int from hev where kind = 'guest_post_submit'),
    'auth_open',              (select count(distinct visit_id)::int from hev where kind = 'auth_open'),
    'sign_in_started',        (select count(distinct visit_id)::int from hev where kind = 'sign_in_started'),
    'sign_in_started_google', (select count(distinct visit_id)::int from hev where kind = 'sign_in_started' and meta->>'method' = 'google'),
    'sign_in_started_email',  (select count(distinct visit_id)::int from hev where kind = 'sign_in_started' and meta->>'method' = 'email'),
    'sign_in_completed',      (select count(distinct visit_id)::int from hev where kind = 'sign_in_completed'),
    -- completions in any visit: an email confirmation link opens a new tab, which is
    -- a new visit that may never send 'human' before the viewer appears
    'sign_in_completed_any_visit', (select count(distinct visit_id)::int from ev where kind = 'sign_in_completed')
  ) into v_out;

  return v_out;
end
$$;

revoke all on function public.admin_signup_funnel(integer) from public, anon;
grant execute on function public.admin_signup_funnel(integer) to authenticated, service_role;
