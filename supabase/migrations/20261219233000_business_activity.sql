begin;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  phone text check (phone is null or char_length(phone) <= 40),
  birth_date date,
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create index customers_business_name_idx on public.customers (business_id, name);

create function clientuyo_private.set_customer_consent_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.marketing_consent then
    new.marketing_consent_at := now();
  end if;
  return new;
end;
$$;
revoke all on function clientuyo_private.set_customer_consent_time() from public, anon, authenticated;
create trigger set_customer_consent_time before insert on public.customers
for each row execute function clientuyo_private.set_customer_consent_time();

alter table public.branches add constraint branches_id_business_unique unique (id, business_id);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  branch_id uuid,
  visit_date date not null,
  spend numeric(10, 2) not null check (spend >= 0),
  points integer generated always as (ceil(spend / 2)::integer) stored,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers(id, business_id),
  foreign key (branch_id, business_id) references public.branches(id, business_id),
  unique (business_id, customer_id, visit_date)
);
create index visits_business_date_idx on public.visits (business_id, visit_date desc);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  points_required integer not null check (points_required > 0),
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  description text not null,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

do $$
begin
  if to_regclass('public.test_customers') is not null then
    insert into public.customers (id, business_id, name, created_by)
    select id, business_id, name, null from public.test_customers;
  end if;
  if to_regclass('public.test_visits') is not null then
    insert into public.visits (id, business_id, customer_id, visit_date, spend)
    select id, business_id, customer_id, visit_date, spend from public.test_visits;
  end if;
  if to_regclass('public.test_rewards') is not null then
    insert into public.rewards (id, business_id, name, points_required, created_by)
    select id, business_id, name, points_required, null from public.test_rewards;
  end if;
  if to_regclass('public.test_campaigns') is not null then
    insert into public.campaigns (id, business_id, name, description, created_by)
    select id, business_id, name, description, null from public.test_campaigns;
  end if;
end;
$$;

alter table public.campaigns add constraint campaigns_description_length
check (char_length(btrim(description)) between 1 and 2000) not valid;

alter table public.customers enable row level security;
alter table public.visits enable row level security;
alter table public.rewards enable row level security;
alter table public.campaigns enable row level security;

revoke all on public.customers, public.visits, public.rewards, public.campaigns from public, anon, authenticated;
grant select on public.customers, public.visits, public.rewards, public.campaigns to authenticated;
grant insert (business_id, name, email, phone, birth_date, marketing_consent) on public.customers to authenticated;
grant insert (business_id, name, points_required) on public.rewards to authenticated;
grant insert (business_id, name, description) on public.campaigns to authenticated;

create policy customers_select on public.customers for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy customers_insert on public.customers for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy visits_select on public.visits for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy rewards_select on public.rewards for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy rewards_insert on public.rewards for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));
create policy campaigns_select on public.campaigns for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));
create policy campaigns_insert on public.campaigns for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));

create function clientuyo_private.business_local_date(business_language text, event_time timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (event_time at time zone case when business_language = 'de' then 'Europe/Berlin' else 'America/Bogota' end)::date;
$$;
revoke all on function clientuyo_private.business_local_date(text, timestamptz) from public, anon, authenticated;

create function public.register_visit(p_business_id uuid, p_customer_id uuid, p_branch_id uuid, p_spend numeric)
returns table (visit_id uuid, points integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  business_language text;
  local_date date;
  new_visit public.visits%rowtype;
begin
  if auth.uid() is null or not (
    clientuyo_private.is_platform_operator() or clientuyo_private.is_business_member(p_business_id)
  ) then
    raise exception 'Not authorized for this business' using errcode = '42501';
  end if;
  if p_spend is null or p_spend::text in ('NaN', 'Infinity', '-Infinity')
    or p_spend <= 0 or p_spend > 99999999.99 or p_spend <> round(p_spend, 2) then
    raise exception 'Invalid purchase amount' using errcode = '22023';
  end if;
  select language into business_language from public.businesses where id = p_business_id;
  if not found then
    raise exception 'Business not found' using errcode = '22023';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and business_id = p_business_id)
    or not exists (select 1 from public.branches where id = p_branch_id and business_id = p_business_id) then
    raise exception 'Customer or branch does not belong to this business' using errcode = '22023';
  end if;
  local_date := clientuyo_private.business_local_date(business_language, now());
  insert into public.visits (business_id, customer_id, branch_id, visit_date, spend, recorded_by)
  values (p_business_id, p_customer_id, p_branch_id, local_date, p_spend, auth.uid())
  returning * into new_visit;
  return query select new_visit.id, new_visit.points;
end;
$$;

revoke all on function public.register_visit(uuid, uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.register_visit(uuid, uuid, uuid, numeric) to authenticated;

commit;
