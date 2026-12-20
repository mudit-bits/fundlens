-- FundLens initial schema (Phase 2)
--
-- Allowed sectors, stages, geographies, fund types and currencies are defined in
-- lib/taxonomy.ts. The CHECK constraints below copy those lists: KEEP THEM IN SYNC.
--
-- Security model:
--   * Row Level Security is enabled on every table.
--   * anon and authenticated get SELECT only, limited by read policies.
--     They get nothing on rate_limits.
--   * All writes go through server code using the secret key (service_role).

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

-- Lowercase text of a fund's name, former names and portfolio company names,
-- used for partial, case-insensitive search. Declared immutable so it can feed
-- a generated column.
create function public.fund_search_text(p_name text, p_aliases text[], p_portfolio jsonb)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(concat_ws(' ',
    p_name,
    array_to_string(p_aliases, ' '),
    (select string_agg(item ->> 'name', ' ')
       from jsonb_array_elements(coalesce(p_portfolio, '[]'::jsonb)) as item)
  ));
$$;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- funds
-- ---------------------------------------------------------------------------

create table public.funds (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(btrim(name)) > 0),
  aliases text[] not null default '{}',
  fund_type text check (fund_type in (
    'vc', 'micro-vc', 'cvc', 'accelerator', 'angel-network', 'family-office', 'private-equity'
  )),
  website text check (website ~ '^https?://'),
  description text,
  location text,
  investment_thesis text,
  sectors text[] check (sectors <@ array[
    'fintech', 'saas', 'enterprise', 'consumer', 'd2c', 'healthtech', 'edtech', 'agritech',
    'climate', 'deeptech', 'ai', 'mobility', 'logistics', 'gaming', 'media', 'b2b-commerce',
    'proptech', 'web3'
  ]::text[]),
  stages text[] check (stages <@ array[
    'pre-seed', 'seed', 'series-a', 'series-b', 'growth'
  ]::text[]),
  geography text[] check (geography <@ array[
    'india', 'south-east-asia', 'us', 'global'
  ]::text[]),
  ticket_min numeric check (ticket_min >= 0),
  ticket_max numeric check (ticket_max >= 0),
  ticket_currency text check (ticket_currency in ('INR', 'USD')),
  ticket_is_estimate boolean not null default false,
  portfolio jsonb not null default '[]'::jsonb check (jsonb_typeof(portfolio) = 'array'),
  source_url text not null check (source_url ~ '^https?://'),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_text text generated always as (public.fund_search_text(name, aliases, portfolio)) stored,
  constraint funds_ticket_range check (ticket_min is null or ticket_max is null or ticket_min <= ticket_max),
  constraint funds_ticket_currency_required check (
    (ticket_min is null and ticket_max is null) or ticket_currency is not null
  )
);

comment on column public.funds.portfolio is 'JSON array of { name, url, sector, source_url }';
comment on column public.funds.search_text is 'Generated: lowercase name, aliases and portfolio names for search';

create trigger funds_set_updated_at
  before update on public.funds
  for each row execute function public.set_updated_at();

create index funds_sectors_idx on public.funds using gin (sectors);
create index funds_stages_idx on public.funds using gin (stages);
create index funds_geography_idx on public.funds using gin (geography);
create index funds_fund_type_idx on public.funds (fund_type);
create index funds_search_text_trgm_idx on public.funds using gin (search_text extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- team_members
-- ---------------------------------------------------------------------------

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  designation text,
  source_url text not null check (source_url ~ '^https?://'),
  created_at timestamptz not null default now(),
  unique (fund_id, name)
);

-- ---------------------------------------------------------------------------
-- fund_contacts
-- ---------------------------------------------------------------------------

create table public.fund_contacts (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  person_name text,
  designation text,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_type text not null check (contact_type in ('generic', 'professional')),
  source_url text not null check (source_url ~ '^https?://'),
  discovery_method text,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'deliverability_checked', 'confirmed')),
  is_public boolean not null default false,
  discovered_at timestamptz not null default now(),
  unique (fund_id, email)
);

comment on column public.fund_contacts.is_public is
  'true for generic contacts; professional contacts stay false until approved';

-- ---------------------------------------------------------------------------
-- sources
-- ---------------------------------------------------------------------------

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  source_url text not null check (source_url ~ '^https?://'),
  source_type text not null check (source_type in ('official_website', 'news', 'database', 'other')),
  extracted_information jsonb not null default '{}'::jsonb
    check (jsonb_typeof(extracted_information) = 'object'),
  last_checked_at timestamptz,
  unique (fund_id, source_url)
);

-- ---------------------------------------------------------------------------
-- scans
-- ---------------------------------------------------------------------------

create table public.scans (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  status text not null default 'running'
    check (status in ('running', 'success', 'partial', 'blocked', 'failed')),
  pages_scanned integer not null default 0 check (pages_scanned >= 0),
  contacts_found integer not null default 0 check (contacts_found >= 0),
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index scans_fund_id_started_at_idx on public.scans (fund_id, started_at desc);
-- At most one running scan per fund.
create unique index scans_one_running_per_fund_idx on public.scans (fund_id) where status = 'running';

-- ---------------------------------------------------------------------------
-- rate_limits (hashed IPs only, never raw addresses)
-- ---------------------------------------------------------------------------

create table public.rate_limits (
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  action text not null check (length(action) between 1 and 64),
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (ip_hash, action, window_start)
);

create index rate_limits_window_start_idx on public.rate_limits (window_start);

-- Adds one request for (ip_hash, action) in the current fixed window and
-- returns the new count. Server-only.
create function public.increment_rate_limit(p_ip_hash text, p_action text, p_window_seconds integer)
returns integer
language sql
set search_path = ''
as $$
  insert into public.rate_limits as r (ip_hash, action, window_start, count)
  values (
    p_ip_hash,
    p_action,
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds),
    1
  )
  on conflict (ip_hash, action, window_start) do update set count = r.count + 1
  returning r.count;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.funds enable row level security;
alter table public.team_members enable row level security;
alter table public.fund_contacts enable row level security;
alter table public.sources enable row level security;
alter table public.scans enable row level security;
alter table public.rate_limits enable row level security;

create policy "Anyone can read funds"
  on public.funds for select to anon, authenticated using (true);

create policy "Anyone can read team members"
  on public.team_members for select to anon, authenticated using (true);

create policy "Anyone can read public contacts"
  on public.fund_contacts for select to anon, authenticated using (is_public);

create policy "Anyone can read sources"
  on public.sources for select to anon, authenticated using (true);

create policy "Anyone can read scans"
  on public.scans for select to anon, authenticated using (true);

-- rate_limits: no policies, so anon and authenticated can never read or write it.

-- ---------------------------------------------------------------------------
-- Grants (explicit; do not rely on project defaults)
-- ---------------------------------------------------------------------------

revoke all on table
  public.funds, public.team_members, public.fund_contacts,
  public.sources, public.scans, public.rate_limits
from anon, authenticated;

grant select on table
  public.funds, public.team_members, public.fund_contacts,
  public.sources, public.scans
to anon, authenticated;

grant select, insert, update, delete on table
  public.funds, public.team_members, public.fund_contacts,
  public.sources, public.scans, public.rate_limits
to service_role;

revoke all on function public.fund_search_text(text, text[], jsonb) from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.increment_rate_limit(text, text, integer) from public, anon, authenticated;

grant execute on function public.fund_search_text(text, text[], jsonb) to service_role;
grant execute on function public.set_updated_at() to service_role;
grant execute on function public.increment_rate_limit(text, text, integer) to service_role;
