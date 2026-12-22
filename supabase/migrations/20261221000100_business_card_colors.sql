begin;

alter table public.businesses
  add column card_accent_color text not null default '#d9f99d'
    check (card_accent_color ~ '^#[0-9a-fA-F]{6}$');

grant update (card_accent_color) on public.businesses to authenticated;

drop function public.get_customer_portal(uuid);
create function public.get_customer_portal(p_token uuid)
returns table (
  business_id uuid, customer_id uuid, business_name text, business_language text,
  card_color text, card_accent_color text,
  logo_path text, card_image_path text, customer_name text,
  visits_total bigint, points bigint, last_visit date, reward_name text,
  visits_required integer, rewards_available bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, c.id, b.name, b.language, b.card_color, b.card_accent_color,
    b.logo_path, b.card_image_path, c.name,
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
revoke all on function public.get_customer_portal(uuid) from public, anon, authenticated;
grant execute on function public.get_customer_portal(uuid) to anon, authenticated;

drop function public.get_my_customer_cards();
create function public.get_my_customer_cards()
returns table (
  business_id uuid, customer_id uuid, business_name text, business_language text,
  card_color text, card_accent_color text,
  logo_path text, card_image_path text, customer_name text,
  visits_total bigint, points bigint, last_visit date, reward_name text,
  visits_required integer, rewards_available bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, c.id, b.name, b.language, b.card_color, b.card_accent_color,
    b.logo_path, b.card_image_path, c.name,
    activity.visits_total, clientuyo_private.customer_point_balance(b.id, c.id), activity.last_visit,
    progress.reward_name, progress.visits_required, progress.available
  from public.customers c
  join public.businesses b on b.id = c.business_id
  cross join lateral (
    select count(*) as visits_total, max(v.visit_date) as last_visit from public.visits v
    where v.business_id = b.id and v.customer_id = c.id
  ) activity
  left join lateral clientuyo_private.visit_reward_progress(b.id, c.id) progress on true
  where lower(btrim(c.email)) = clientuyo_private.verified_customer_email()
    and clientuyo_private.owns_unambiguous_customer(c.id)
  order by b.name, c.id;
$$;
revoke all on function public.get_my_customer_cards() from public, anon, authenticated;
grant execute on function public.get_my_customer_cards() to authenticated;

commit;
