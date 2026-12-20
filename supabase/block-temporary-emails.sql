-- Interline: turn away sign-ups from temporary email addresses
-- (mailinator.com, guerrillamail.com, yopmail.com and the like).
--
-- Run the whole script in Supabase's SQL editor. Running it again is safe. It
-- ends by showing how many domains the list has. Then turn the check on under
-- Authentication → Auth Hooks → Add hook → Before User Created: Postgres,
-- schema "private", function "hook_block_temporary_email".
--
-- The list comes from github.com/disposable-email-domains/disposable-email-domains,
-- which adds a domain only with proof that a throwaway-address site uses it.
-- It is downloaded again every Monday at 04:00 UTC.
--
-- By hand, in the SQL editor:
--   Download the list now:        select private.refresh_temporary_email_domains();
--   Let a listed domain through:  insert into private.allowed_email_domains (domain) values ('example.com');
--   See the weekly downloads:     select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
--   Stop the weekly download:     select cron.unschedule('refresh-temporary-email-domains');

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

-- Supabase's Data API doesn't serve this schema: only the database and sign-in use it.
create schema if not exists private;

-- Domains of temporary-mail services.
create table if not exists private.temporary_email_domains (
  domain text primary key
);

-- Domains to let through even when the list has them. Downloads leave this table alone.
create table if not exists private.allowed_email_domains (
  domain text primary key
);

-- Sign-in (the supabase_auth_admin role) may read both tables; the API's roles may not.
alter table private.temporary_email_domains enable row level security;
alter table private.allowed_email_domains enable row level security;
drop policy if exists "Sign-in reads the list" on private.temporary_email_domains;
create policy "Sign-in reads the list" on private.temporary_email_domains
  for select to supabase_auth_admin using (true);
drop policy if exists "Sign-in reads the exceptions" on private.allowed_email_domains;
create policy "Sign-in reads the exceptions" on private.allowed_email_domains
  for select to supabase_auth_admin using (true);
revoke all on private.temporary_email_domains, private.allowed_email_domains from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant select on private.temporary_email_domains, private.allowed_email_domains to supabase_auth_admin;

-- Supabase runs this before it creates an account. It turns the address away
-- when its domain, or a domain above it (mail.example.com → example.com), is on
-- the list and none of them is an exception. Addresses it lets through, and
-- sign-ups without an email address, go ahead.
create or replace function private.hook_block_temporary_email(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  domain_part text := rtrim(lower(split_part(coalesce(event -> 'user' ->> 'email', ''), '@', 2)), '.');
  candidates text[] := '{}';
begin
  while position('.' in domain_part) > 0 loop
    candidates := candidates || domain_part;
    domain_part := substr(domain_part, position('.' in domain_part) + 1);
  end loop;

  if exists (select 1 from private.temporary_email_domains t where t.domain = any (candidates))
    and not exists (select 1 from private.allowed_email_domains a where a.domain = any (candidates))
  then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Temporary email addresses can''t be used.'
      )
    );
  end if;

  return '{}'::jsonb;
end;
$$;

grant execute on function private.hook_block_temporary_email(jsonb) to supabase_auth_admin;
revoke execute on function private.hook_block_temporary_email(jsonb) from public, anon, authenticated;

-- Makes the list the domains in `list`, one per line, unless it has fewer than
-- 1,000 of them, which would mean the download went wrong. Gives how many
-- domains the list has.
create or replace function private.replace_temporary_email_domains(list text)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  domains text[];
begin
  select coalesce(array_agg(distinct line_domain), '{}') into domains
  from (
    select lower(trim(line)) as line_domain
    from regexp_split_to_table(list, '\r?\n') as line
  ) as lines
  where line_domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$';

  if cardinality(domains) < 1000 then
    raise exception 'The new list has only % domains, so it looks wrong. The current list stays.', cardinality(domains);
  end if;

  delete from private.temporary_email_domains t
  where not exists (select 1 from unnest(domains) as fresh (domain) where fresh.domain = t.domain);
  insert into private.temporary_email_domains (domain)
  select unnest(domains)
  on conflict (domain) do nothing;

  return cardinality(domains);
end;
$$;

-- Downloads the list and swaps it in. If the download fails, the current list stays.
create or replace function private.refresh_temporary_email_domains()
returns integer
language plpgsql
set search_path = extensions
as $$
declare
  response extensions.http_response;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '30000');
  response := extensions.http_get(
    'https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf'
  );
  if response.status <> 200 then
    raise exception 'The download failed with HTTP status %. The current list stays.', response.status;
  end if;
  return private.replace_temporary_email_domains(response.content);
end;
$$;

revoke execute on function private.replace_temporary_email_domains(text) from public, anon, authenticated;
revoke execute on function private.refresh_temporary_email_domains() from public, anon, authenticated;

-- Download the list again every Monday at 04:00 UTC.
select cron.unschedule(jobid) from cron.job where jobname = 'refresh-temporary-email-domains';
select cron.schedule(
  'refresh-temporary-email-domains',
  '0 4 * * 1',
  'select private.refresh_temporary_email_domains()'
);

-- Download the list now, and check that the hook uses it. If anything fails,
-- the SQL editor undoes the whole script.
do $$
begin
  perform private.refresh_temporary_email_domains();
  if private.hook_block_temporary_email('{"user": {"email": "test@mailinator.com"}}') -> 'error' is null then
    raise exception 'Check failed: mailinator.com should be turned away.';
  end if;
  if private.hook_block_temporary_email('{"user": {"email": "test@gmail.com"}}') <> '{}'::jsonb then
    raise exception 'Check failed: gmail.com should be let through.';
  end if;
end;
$$;

select count(*) as domains_on_the_list from private.temporary_email_domains;
