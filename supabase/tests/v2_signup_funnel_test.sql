-- Honest sign-up funnel (0080). Runs as the real API roles inside a transaction
-- that ROLLS BACK.
--
-- Checks:
--   * record_event accepts the four new kinds (human, sign_in_started,
--     sign_in_completed, guest_post_submit) from anon.
--   * sign_in_started keeps meta.method only as 'google' or 'email'; any other
--     value or extra key is stripped and the event is kept without meta.
--   * human, sign_in_completed and guest_post_submit keep no meta at all.
--   * public.admin_signup_funnel is not executable by anon, returns not_allowed for
--     an ordinary member, and for a platform admin counts only visits that sent
--     'human': a bot-like visit with many composer_open events adds nothing to the
--     funnel steps, only to all_visits.

\set ON_ERROR_STOP 1
begin;
set local statement_timeout = '60s';

create function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claim.sub', '', true);
  else
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claim.sub', uid::text, true);
  end if;
end $$;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

create function pg_temp.expect(label text, ok boolean) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL %', label; end if;
  raise notice 'ok   %', label;
end $$;

-- ------------------------------------------------------------ fixtures

delete from private.analytics_event;

create temp table f as
  select gen_random_uuid() as staff,
         gen_random_uuid() as member,
         gen_random_uuid() as v_person,   -- human, writes, posts as guest, signs in with Google
         gen_random_uuid() as v_bot,      -- no human signal, bursts composer_open
         gen_random_uuid() as v_reader,   -- human, opens sign-in, tries email with a junk method
         gen_random_uuid() as v_link;     -- email-link tab: completes without a human signal
grant select on f to anon, authenticated;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select staff, 'staff-' || left(staff::text, 8) || '@fn80.test', now(), '{"full_name":"Staff"}'::jsonb from f
union all
select member, 'mem-' || left(member::text, 8) || '@fn80.test', now(), '{"full_name":"Member"}'::jsonb from f;

insert into public.platform_admin (user_id, granted_by)
select staff, staff from f;

-- ------------------------------------------------------------ record_event as anon

select pg_temp.as_user(null);

select public.record_event((select v_person from f), 'page_view', '/', null, null, null, '{}'::jsonb);
select public.record_event((select v_person from f), 'human', '/', null, null, null, '{"x":"y"}'::jsonb);
select public.record_event((select v_person from f), 'composer_open', '/', null, null, null, '{}'::jsonb);
select public.record_event((select v_person from f), 'guest_post_submit', '/', null, null, null, '{"title":"secret"}'::jsonb);
select public.record_event((select v_person from f), 'auth_open', '/', null, null, null, '{"trigger":"post feedback"}'::jsonb);
select public.record_event((select v_person from f), 'sign_in_started', '/', null, null, null, '{"method":"google","email":"a@b.test"}'::jsonb);
select public.record_event((select v_person from f), 'sign_in_completed', '/', null, null, null, '{"uid":"x"}'::jsonb);

select public.record_event((select v_bot from f), 'page_view', '/', null, null, null, '{}'::jsonb)
  from generate_series(1, 2);
select public.record_event((select v_bot from f), 'composer_open', '/', null, null, null, '{}'::jsonb)
  from generate_series(1, 22);
select public.record_event((select v_bot from f), 'auth_open', '/', null, null, null, '{}'::jsonb);

select public.record_event((select v_reader from f), 'human', '/', null, null, null, '{}'::jsonb);
select public.record_event((select v_reader from f), 'auth_open', '/', null, null, null, '{"trigger":"nav"}'::jsonb);
select public.record_event((select v_reader from f), 'sign_in_started', '/', null, null, null, '{"method":"carrier pigeon"}'::jsonb);
select public.record_event((select v_reader from f), 'sign_in_started', '/', null, null, null, '{"method":"email"}'::jsonb);
select public.record_event((select v_reader from f), 'sign_in_started', '/', null, null, null, '{"method":5}'::jsonb);

select public.record_event((select v_link from f), 'sign_in_completed', '/', null, null, null, '{}'::jsonb);

select pg_temp.as_owner();

select pg_temp.expect('0080: the four new kinds are recorded',
  (select count(distinct kind) from private.analytics_event
    where kind in ('human', 'sign_in_started', 'sign_in_completed', 'guest_post_submit')) = 4);
select pg_temp.expect('0080: sign_in_started keeps method google and strips other keys',
  (select meta from private.analytics_event where visit_id = (select v_person from f) and kind = 'sign_in_started')
    = '{"method":"google"}'::jsonb);
select pg_temp.expect('0080: sign_in_started keeps method email',
  exists (select 1 from private.analytics_event
           where visit_id = (select v_reader from f) and kind = 'sign_in_started' and meta = '{"method":"email"}'::jsonb));
select pg_temp.expect('0080: sign_in_started with an unknown or non-string method is kept without meta',
  (select count(*) from private.analytics_event
    where visit_id = (select v_reader from f) and kind = 'sign_in_started' and meta = '{}'::jsonb) = 2);
select pg_temp.expect('0080: human, sign_in_completed and guest_post_submit keep no meta',
  not exists (select 1 from private.analytics_event
               where kind in ('human', 'sign_in_completed', 'guest_post_submit') and meta <> '{}'::jsonb));

-- ------------------------------------------------------------ admin_signup_funnel guard & counts

select pg_temp.expect('0080: anon cannot execute admin_signup_funnel',
  not has_function_privilege('anon', 'public.admin_signup_funnel(integer)', 'execute'));

select pg_temp.as_user((select member from f));
select pg_temp.expect('0080: ordinary member gets not_allowed from admin_signup_funnel',
  (select (public.admin_signup_funnel(7)->>'error') = 'not_allowed'));

select pg_temp.as_user((select staff from f));
create temp table fn_res as select public.admin_signup_funnel(7) as body;
select pg_temp.as_owner();

select pg_temp.expect('0080: platform admin gets ok=true', (select (body->>'ok')::boolean from fn_res));
select pg_temp.expect('0080: all_visits counts every visit (4)', (select (body->>'all_visits')::int from fn_res) = 4);
select pg_temp.expect('0080: human_visits counts only visits that sent human (2)', (select (body->>'human_visits')::int from fn_res) = 2);
select pg_temp.expect('0080: composer_open counts human visits only (bot burst ignored)', (select (body->>'composer_open')::int from fn_res) = 1);
select pg_temp.expect('0080: guest_post_submit = 1', (select (body->>'guest_post_submit')::int from fn_res) = 1);
select pg_temp.expect('0080: auth_open counts human visits only (2)', (select (body->>'auth_open')::int from fn_res) = 2);
select pg_temp.expect('0080: sign_in_started counts distinct human visits (2)', (select (body->>'sign_in_started')::int from fn_res) = 2);
select pg_temp.expect('0080: sign_in_started split by method',
  (select (body->>'sign_in_started_google')::int = 1 and (body->>'sign_in_started_email')::int = 1 from fn_res));
select pg_temp.expect('0080: sign_in_completed counts human visits only (1)', (select (body->>'sign_in_completed')::int from fn_res) = 1);
select pg_temp.expect('0080: sign_in_completed_any_visit includes the email-link tab (2)',
  (select (body->>'sign_in_completed_any_visit')::int from fn_res) = 2);

select pg_temp.as_user((select staff from f));
select pg_temp.expect('0080: the window is clamped to 30 days',
  (select (public.admin_signup_funnel(365)->>'days')::int = 30 and (public.admin_signup_funnel(0)->>'days')::int = 1));
select pg_temp.as_owner();

rollback;
