begin;

create table public.visit_reward_programs (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  visits_required integer not null check (visits_required between 1 and 100000),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.visit_reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.visit_reward_programs(business_id) on delete cascade,
  customer_id uuid not null,
  branch_id uuid not null,
  request_id uuid not null unique,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete cascade,
  foreign key (branch_id, business_id) references public.branches(id, business_id)
);
create index visit_reward_redemptions_customer_idx on public.visit_reward_redemptions (business_id, customer_id);

alter table public.visit_reward_programs enable row level security;
alter table public.visit_reward_redemptions enable row level security;
revoke all on public.visit_reward_programs, public.visit_reward_redemptions from public, anon, authenticated;
grant select on public.visit_reward_programs, public.visit_reward_redemptions to authenticated;
grant insert (business_id, name, visits_required) on public.visit_reward_programs to authenticated;
create policy visit_reward_programs_select on public.visit_reward_programs for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));
create policy visit_reward_programs_insert on public.visit_reward_programs for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));
create policy visit_reward_redemptions_select on public.visit_reward_redemptions for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));

create function clientuyo_private.visit_reward_progress(p_business_id uuid, p_customer_id uuid)
returns table (reward_name text, visits_required integer, visits_total bigint, available bigint)
language sql
stable
set search_path = ''
as $$
  select program.name, program.visits_required, visits.total,
    visits.total / program.visits_required - redemptions.total
  from public.visit_reward_programs program
  cross join lateral (
    select count(*) as total from public.visits v
    where v.business_id = p_business_id and v.customer_id = p_customer_id
  ) visits
  cross join lateral (
    select count(*) as total from public.visit_reward_redemptions r
    where r.business_id = p_business_id and r.customer_id = p_customer_id
  ) redemptions
  where program.business_id = p_business_id;
$$;
revoke all on function clientuyo_private.visit_reward_progress(uuid, uuid) from public, anon, authenticated;

create function public.get_visit_reward_progress(p_business_id uuid, p_customer_id uuid)
returns table (reward_name text, visits_required integer, visits_total bigint, available bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not (
    clientuyo_private.is_platform_operator() or clientuyo_private.is_business_member(p_business_id)
  ) then
    raise exception 'Not authorized for this business' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and business_id = p_business_id) then
    raise exception 'Customer not found in this business' using errcode = '22023';
  end if;
  return query select * from clientuyo_private.visit_reward_progress(p_business_id, p_customer_id);
end;
$$;

create function public.redeem_visit_reward(p_business_id uuid, p_customer_id uuid, p_branch_id uuid, p_request_id uuid)
returns table (redemption_id uuid, redeemed_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous public.visit_reward_redemptions%rowtype;
  remaining bigint;
begin
  if auth.uid() is null or not (
    clientuyo_private.is_platform_operator() or clientuyo_private.is_business_member(p_business_id)
  ) then
    raise exception 'Not authorized for this business' using errcode = '42501';
  end if;
  if p_request_id is null or not exists (
    select 1 from public.branches where id = p_branch_id and business_id = p_business_id
  ) then
    raise exception 'Invalid request or branch' using errcode = '22023';
  end if;
  perform 1 from public.customers where id = p_customer_id and business_id = p_business_id for update;
  if not found then
    raise exception 'Customer not found in this business' using errcode = '22023';
  end if;
  select * into previous from public.visit_reward_redemptions where request_id = p_request_id;
  if found then
    if previous.business_id <> p_business_id or previous.customer_id <> p_customer_id
      or previous.branch_id <> p_branch_id or previous.recorded_by is distinct from auth.uid() then
      raise exception 'Request already used' using errcode = '22023';
    end if;
    return query select previous.id, previous.created_at;
    return;
  end if;
  select progress.available into remaining
  from clientuyo_private.visit_reward_progress(p_business_id, p_customer_id) progress;
  if remaining is null or remaining < 1 then
    raise exception 'No reward available' using errcode = 'P0001';
  end if;
  insert into public.visit_reward_redemptions (business_id, customer_id, branch_id, request_id, recorded_by)
  values (p_business_id, p_customer_id, p_branch_id, p_request_id, auth.uid())
  returning id, created_at into redemption_id, redeemed_at;
  return next;
end;
$$;

create table clientuyo_private.customer_portal_links (
  business_id uuid not null,
  customer_id uuid not null,
  token uuid not null default gen_random_uuid() unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (business_id, customer_id),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete cascade
);
alter table clientuyo_private.customer_portal_links enable row level security;
revoke all on clientuyo_private.customer_portal_links from public, anon, authenticated;

create function public.issue_customer_portal_link(p_business_id uuid, p_customer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  result uuid;
begin
  if auth.uid() is null or not (
    clientuyo_private.is_platform_operator() or clientuyo_private.is_business_admin(p_business_id)
  ) then
    raise exception 'Not authorized for this business' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and business_id = p_business_id) then
    raise exception 'Customer not found in this business' using errcode = '22023';
  end if;
  insert into clientuyo_private.customer_portal_links (business_id, customer_id, created_by)
  values (p_business_id, p_customer_id, auth.uid())
  on conflict (business_id, customer_id) do update set customer_id = excluded.customer_id
  returning token into result;
  return result;
end;
$$;

create function public.revoke_customer_portal_link(p_business_id uuid, p_customer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not (
    clientuyo_private.is_platform_operator() or clientuyo_private.is_business_admin(p_business_id)
  ) then
    raise exception 'Not authorized for this business' using errcode = '42501';
  end if;
  delete from clientuyo_private.customer_portal_links
  where business_id = p_business_id and customer_id = p_customer_id;
  if not found then
    raise exception 'Customer portal link not found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.get_customer_portal(p_token uuid)
returns table (
  business_id uuid, customer_id uuid, business_name text, business_language text,
  card_color text, customer_name text, visits_total bigint, points bigint,
  last_visit date, reward_name text, visits_required integer, rewards_available bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, c.id, b.name, b.language, b.card_color, c.name,
    activity.visits_total, activity.points, activity.last_visit,
    progress.reward_name, progress.visits_required, progress.available
  from clientuyo_private.customer_portal_links link
  join public.customers c on c.id = link.customer_id and c.business_id = link.business_id
  join public.businesses b on b.id = link.business_id
  cross join lateral (
    select count(*) as visits_total, coalesce(sum(v.points), 0)::bigint as points, max(v.visit_date) as last_visit
    from public.visits v where v.customer_id = c.id and v.business_id = b.id
  ) activity
  left join lateral clientuyo_private.visit_reward_progress(b.id, c.id) progress on true
  where link.token = p_token;
$$;

revoke all on function public.get_visit_reward_progress(uuid, uuid) from public, anon, authenticated;
revoke all on function public.redeem_visit_reward(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.issue_customer_portal_link(uuid, uuid) from public, anon, authenticated;
revoke all on function public.revoke_customer_portal_link(uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_customer_portal(uuid) from public, anon, authenticated;
grant execute on function public.get_visit_reward_progress(uuid, uuid) to authenticated;
grant execute on function public.redeem_visit_reward(uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.issue_customer_portal_link(uuid, uuid) to authenticated;
grant execute on function public.revoke_customer_portal_link(uuid, uuid) to authenticated;
grant execute on function public.get_customer_portal(uuid) to anon, authenticated;

commit;
