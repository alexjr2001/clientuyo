begin;

create table public.test_customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  fixture_key text not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  unique (business_id, fixture_key),
  unique (id, business_id)
);

create table public.test_visits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  fixture_key text not null,
  visit_date date not null,
  spend numeric(10, 2) not null check (spend >= 0),
  points integer generated always as (ceil(spend / 2)::integer) stored,
  foreign key (customer_id, business_id) references public.test_customers(id, business_id) on delete cascade,
  unique (business_id, fixture_key),
  unique (business_id, customer_id, visit_date)
);

create table public.test_rewards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  fixture_key text not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  points_required integer not null check (points_required > 0),
  unique (business_id, fixture_key)
);

create table public.test_campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  fixture_key text not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  description text not null,
  unique (business_id, fixture_key)
);

alter table public.test_customers enable row level security;
alter table public.test_visits enable row level security;
alter table public.test_rewards enable row level security;
alter table public.test_campaigns enable row level security;

revoke all on public.test_customers, public.test_visits, public.test_rewards, public.test_campaigns from public, anon, authenticated;
grant select on public.test_customers, public.test_visits, public.test_rewards, public.test_campaigns to authenticated;

create policy test_customers_select on public.test_customers for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy test_visits_select on public.test_visits for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy test_rewards_select on public.test_rewards for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy test_campaigns_select on public.test_campaigns for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));

commit;
