-- FundLens: Row Level Security and constraint check.
--
-- Paste this whole file into Supabase Dashboard -> SQL Editor and click Run.
-- It ALWAYS ends with an error on purpose: the error message contains the
-- results, and the error cancels the whole run, so NOTHING is saved.
-- The test fund below is a dummy record, not investor data.
--
-- Expected: "ERROR: RLS CHECK RESULTS (nothing was saved): ..." with every check = true.

create temporary table rls_results (check_name text, passed boolean);

-- Test data, as the database owner (bypasses RLS)
insert into public.funds (id, slug, name, source_url)
values ('11111111-1111-1111-1111-111111111111', 'rls-test-fund', 'RLS TEST (never saved)', 'https://example.com');

insert into public.fund_contacts (fund_id, email, contact_type, source_url, is_public) values
  ('11111111-1111-1111-1111-111111111111', 'public-test@example.com', 'generic', 'https://example.com', true),
  ('11111111-1111-1111-1111-111111111111', 'hidden-test@example.com', 'professional', 'https://example.com', false);

-- Constraint checks: each bad write must fail
do $$
begin
  begin
    insert into public.funds (slug, name, source_url, sectors)
    values ('bad-sector', 'x', 'https://example.com', array['not-a-sector']);
    insert into rls_results values ('bad_sector_rejected', false);
  exception when check_violation then
    insert into rls_results values ('bad_sector_rejected', true);
  end;

  begin
    insert into public.funds (slug, name, source_url, ticket_min, ticket_max, ticket_currency)
    values ('bad-range', 'x', 'https://example.com', 10, 5, 'USD');
    insert into rls_results values ('min_above_max_rejected', false);
  exception when check_violation then
    insert into rls_results values ('min_above_max_rejected', true);
  end;

  begin
    insert into public.funds (slug, name, source_url, ticket_min)
    values ('no-currency', 'x', 'https://example.com', 10);
    insert into rls_results values ('ticket_without_currency_rejected', false);
  exception when check_violation then
    insert into rls_results values ('ticket_without_currency_rejected', true);
  end;

  begin
    insert into public.fund_contacts (fund_id, email, contact_type, source_url)
    values ('11111111-1111-1111-1111-111111111111', 'Upper@Example.com', 'generic', 'https://example.com');
    insert into rls_results values ('uppercase_email_rejected', false);
  exception when check_violation then
    insert into rls_results values ('uppercase_email_rejected', true);
  end;

  begin
    insert into public.fund_contacts (fund_id, email, contact_type, source_url)
    values ('11111111-1111-1111-1111-111111111111', 'public-test@example.com', 'generic', 'https://example.com');
    insert into rls_results values ('duplicate_contact_rejected', false);
  exception when unique_violation then
    insert into rls_results values ('duplicate_contact_rejected', true);
  end;
end $$;

-- Act as the public (anon) role. Results are kept in session settings,
-- because anon cannot write to the results table.
set role anon;

select set_config('rls.contacts', coalesce((
  select count(*) = 1 and bool_and(is_public)
  from public.fund_contacts
  where fund_id = '11111111-1111-1111-1111-111111111111'
), false)::text, false);

select set_config('rls.fund_read', (
  select (count(*) = 1)::text from public.funds where slug = 'rls-test-fund'
), false);

do $$
begin
  begin
    perform 1 from public.rate_limits limit 1;
    perform set_config('rls.rate_read', 'false', false);
  exception when insufficient_privilege then
    perform set_config('rls.rate_read', 'true', false);
  end;

  begin
    insert into public.funds (slug, name, source_url) values ('anon-write', 'x', 'https://example.com');
    perform set_config('rls.fund_insert', 'false', false);
  exception when insufficient_privilege then
    perform set_config('rls.fund_insert', 'true', false);
  end;
end $$;

reset role;

insert into rls_results values
  ('anon_sees_only_the_public_contact', current_setting('rls.contacts')::boolean),
  ('anon_can_read_funds', current_setting('rls.fund_read')::boolean),
  ('anon_cannot_read_rate_limits', current_setting('rls.rate_read')::boolean),
  ('anon_cannot_insert_fund', current_setting('rls.fund_insert')::boolean);

-- Search column: former names and portfolio companies are searchable, case-insensitively
update public.funds
set aliases = array['Old Name Capital'], portfolio = '[{"name": "Zeta Robotics"}]'::jsonb
where slug = 'rls-test-fund';

insert into rls_results
select 'search_finds_alias_and_portfolio',
  exists (select 1 from public.funds where slug = 'rls-test-fund' and search_text ilike '%old name%')
  and exists (select 1 from public.funds where slug = 'rls-test-fund' and search_text ilike '%ZETA rob%');

-- Deleting a fund deletes its contacts (cascade)
delete from public.funds where slug = 'rls-test-fund';
insert into rls_results
select 'contacts_deleted_with_fund', count(*) = 0
from public.fund_contacts where fund_id = '11111111-1111-1111-1111-111111111111';

-- Report and cancel everything
do $$
declare
  summary text;
  failures integer;
begin
  select string_agg(check_name || '=' || passed, ', ' order by check_name),
         count(*) filter (where passed is distinct from true)
  into summary, failures
  from rls_results;
  raise exception 'RLS CHECK RESULTS (nothing was saved): % failed. %', failures, summary;
end $$;
