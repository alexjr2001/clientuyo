begin;

alter table public.rewards add constraint rewards_id_business_unique unique (id, business_id);

create table public.point_reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  reward_id uuid not null,
  reward_name text not null check (char_length(btrim(reward_name)) between 1 and 100),
  branch_id uuid not null,
  points_spent integer not null check (points_spent > 0),
  request_id uuid not null unique,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete cascade,
  foreign key (reward_id, business_id) references public.rewards(id, business_id) on delete restrict,
  foreign key (branch_id, business_id) references public.branches(id, business_id)
);
create index point_reward_redemptions_customer_idx on public.point_reward_redemptions (business_id, customer_id, created_at desc);

alter table public.point_reward_redemptions enable row level security;
revoke all on public.point_reward_redemptions from public, anon, authenticated;
grant select on public.point_reward_redemptions to authenticated;
create policy point_reward_redemptions_select on public.point_reward_redemptions for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));

create function clientuyo_private.customer_point_balance(p_business_id uuid, p_customer_id uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce((select sum(v.points)::bigint from public.visits v
    where v.business_id = p_business_id and v.customer_id = p_customer_id), 0)
    - coalesce((select sum(r.points_spent)::bigint from public.point_reward_redemptions r
    where r.business_id = p_business_id and r.customer_id = p_customer_id), 0);
$$;
revoke all on function clientuyo_private.customer_point_balance(uuid, uuid) from public, anon, authenticated;

create function public.get_customer_points(p_business_id uuid, p_customer_id uuid)
returns bigint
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
  return clientuyo_private.customer_point_balance(p_business_id, p_customer_id);
end;
$$;

create function public.redeem_point_reward(
  p_business_id uuid,
  p_customer_id uuid,
  p_reward_id uuid,
  p_branch_id uuid,
  p_request_id uuid
)
returns table (redemption_id uuid, reward_name text, points_spent integer, redeemed_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous public.point_reward_redemptions%rowtype;
  selected_reward public.rewards%rowtype;
  balance bigint;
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
  select * into previous from public.point_reward_redemptions where request_id = p_request_id;
  if found then
    if previous.business_id <> p_business_id or previous.customer_id <> p_customer_id
      or previous.reward_id <> p_reward_id or previous.branch_id <> p_branch_id
      or previous.recorded_by is distinct from auth.uid() then
      raise exception 'Request already used' using errcode = '22023';
    end if;
    return query select previous.id, previous.reward_name, previous.points_spent, previous.created_at;
    return;
  end if;
  select * into selected_reward from public.rewards
  where id = p_reward_id and business_id = p_business_id;
  if not found then
    raise exception 'Reward not found in this business' using errcode = '22023';
  end if;
  balance := clientuyo_private.customer_point_balance(p_business_id, p_customer_id);
  if balance < selected_reward.points_required then
    raise exception 'Not enough points for this reward' using errcode = 'P0001';
  end if;
  insert into public.point_reward_redemptions (
    business_id, customer_id, reward_id, reward_name, branch_id, points_spent, request_id, recorded_by
  )
  values (
    p_business_id, p_customer_id, selected_reward.id, selected_reward.name, p_branch_id,
    selected_reward.points_required, p_request_id, auth.uid()
  )
  returning id, created_at into redemption_id, redeemed_at;
  reward_name := selected_reward.name;
  points_spent := selected_reward.points_required;
  return next;
end;
$$;

create function public.get_customer_point_history(p_token uuid)
returns table (reward_name text, points_spent integer, redeemed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select redemption.reward_name, redemption.points_spent, redemption.created_at
  from clientuyo_private.customer_portal_links link
  join public.point_reward_redemptions redemption
    on redemption.business_id = link.business_id and redemption.customer_id = link.customer_id
  where link.token = p_token
  order by redemption.created_at desc
  limit 20;
$$;

create function public.get_customer_point_rewards(p_token uuid)
returns table (reward_id uuid, reward_name text, points_required integer, points_remaining bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select reward.id, reward.name, reward.points_required,
    greatest(reward.points_required - clientuyo_private.customer_point_balance(link.business_id, link.customer_id), 0)
  from clientuyo_private.customer_portal_links link
  join public.rewards reward on reward.business_id = link.business_id
  where link.token = p_token
  order by reward.points_required, reward.name;
$$;

create or replace function public.get_customer_portal(p_token uuid)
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
    activity.visits_total, activity.earned_points - points_spent.total, activity.last_visit,
    progress.reward_name, progress.visits_required, progress.available
  from clientuyo_private.customer_portal_links link
  join public.customers c on c.id = link.customer_id and c.business_id = link.business_id
  join public.businesses b on b.id = link.business_id
  cross join lateral (
    select count(*) as visits_total, coalesce(sum(v.points), 0)::bigint as earned_points, max(v.visit_date) as last_visit
    from public.visits v where v.customer_id = c.id and v.business_id = b.id
  ) activity
  cross join lateral (
    select coalesce(sum(r.points_spent), 0)::bigint as total
    from public.point_reward_redemptions r where r.customer_id = c.id and r.business_id = b.id
  ) points_spent
  left join lateral clientuyo_private.visit_reward_progress(b.id, c.id) progress on true
  where link.token = p_token;
$$;

revoke all on function public.get_customer_points(uuid, uuid) from public, anon, authenticated;
revoke all on function public.redeem_point_reward(uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_customer_point_history(uuid) from public, anon, authenticated;
revoke all on function public.get_customer_point_rewards(uuid) from public, anon, authenticated;
grant execute on function public.get_customer_points(uuid, uuid) to authenticated;
grant execute on function public.redeem_point_reward(uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.get_customer_point_history(uuid) to anon, authenticated;
grant execute on function public.get_customer_point_rewards(uuid) to anon, authenticated;

commit;
