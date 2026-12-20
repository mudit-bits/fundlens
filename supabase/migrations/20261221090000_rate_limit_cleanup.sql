-- Old rate-limit rows were never removed. Each call now deletes rows from
-- windows that ended long ago (older than 2 days), using an index on
-- window_start so the delete stays cheap. Windows longer than 1 day are
-- refused, so no live window is ever deleted.

create index if not exists rate_limits_window_start_idx on public.rate_limits (window_start);

create or replace function public.increment_rate_limit(p_ip_hash text, p_action text, p_window_seconds integer)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'window must be between 1 second and 1 day';
  end if;

  delete from public.rate_limits where window_start < now() - interval '2 days';

  insert into public.rate_limits as r (ip_hash, action, window_start, count)
  values (
    p_ip_hash,
    p_action,
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds),
    1
  )
  on conflict (ip_hash, action, window_start) do update set count = r.count + 1
  returning r.count into v_count;

  return v_count;
end;
$$;

-- create or replace keeps existing grants; restated so they stay explicit.
revoke all on function public.increment_rate_limit(text, text, integer) from public, anon, authenticated;
grant execute on function public.increment_rate_limit(text, text, integer) to service_role;
