begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-images',
  'business-images',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function clientuyo_private.can_manage_business_image(target_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when target_path is null
        or split_part(target_path, '/', 1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then false
      else
        clientuyo_private.is_platform_operator()
        or clientuyo_private.is_business_admin(split_part(target_path, '/', 1)::uuid)
    end;
$$;
revoke all on function clientuyo_private.can_manage_business_image(text) from public, anon, authenticated;
grant execute on function clientuyo_private.can_manage_business_image(text) to authenticated;

drop policy if exists business_images_read on storage.objects;
drop policy if exists business_images_insert on storage.objects;
drop policy if exists business_images_update on storage.objects;
drop policy if exists business_images_delete on storage.objects;

create policy business_images_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'business-images');

create policy business_images_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'business-images'
  and clientuyo_private.can_manage_business_image(name)
);

create policy business_images_update on storage.objects
for update to authenticated
using (
  bucket_id = 'business-images'
  and clientuyo_private.can_manage_business_image(name)
)
with check (
  bucket_id = 'business-images'
  and clientuyo_private.can_manage_business_image(name)
);

create policy business_images_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'business-images'
  and clientuyo_private.can_manage_business_image(name)
);

drop function public.get_customer_portal(uuid);
create function public.get_customer_portal(p_token uuid)
returns table (
  business_id uuid, customer_id uuid, business_name text, business_language text,
  card_color text, logo_path text, card_image_path text, customer_name text,
  visits_total bigint, points bigint, last_visit date, reward_name text,
  visits_required integer, rewards_available bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, c.id, b.name, b.language, b.card_color, b.logo_path, b.card_image_path, c.name,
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
  card_color text, logo_path text, card_image_path text, customer_name text,
  visits_total bigint, points bigint, last_visit date, reward_name text,
  visits_required integer, rewards_available bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, c.id, b.name, b.language, b.card_color, b.logo_path, b.card_image_path, c.name,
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
