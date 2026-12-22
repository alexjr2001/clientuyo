begin;

alter table clientuyo_private.customer_profiles
  add column photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'customer-profile-images',
  'customer-profile-images',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists customer_profile_images_read on storage.objects;
drop policy if exists customer_profile_images_insert on storage.objects;
drop policy if exists customer_profile_images_delete on storage.objects;

create policy customer_profile_images_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'customer-profile-images');

create policy customer_profile_images_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'customer-profile-images'
  and split_part(name, '/', 1) = auth.uid()::text
);

create policy customer_profile_images_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'customer-profile-images'
  and split_part(name, '/', 1) = auth.uid()::text
);

drop function public.get_customer_account();
create function public.get_customer_account()
returns table (name text, phone text, birth_date date, photo_path text, ambiguous_businesses bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform clientuyo_private.verified_customer_email();
  return query select
    case when profile.user_id is not null then profile.name else existing.name end,
    case when profile.user_id is not null then profile.phone else existing.phone end,
    case when profile.user_id is not null then profile.birth_date else existing.birth_date end,
    profile.photo_path,
    (select count(*) from (
      select c.business_id from public.customers c
      where lower(btrim(c.email)) = clientuyo_private.verified_customer_email()
      group by c.business_id having count(*) > 1
    ) duplicate_businesses)
  from (select 1) verified
  left join clientuyo_private.customer_profiles profile on profile.user_id = auth.uid()
  left join lateral (
    select c.name, c.phone, c.birth_date
    from public.customers c
    where lower(btrim(c.email)) = clientuyo_private.verified_customer_email()
      and clientuyo_private.owns_unambiguous_customer(c.id)
    order by c.created_at desc, c.id
    limit 1
  ) existing on true;
end;
$$;
revoke all on function public.get_customer_account() from public, anon, authenticated;
grant execute on function public.get_customer_account() to authenticated;

drop function public.save_customer_profile(text, text, date);
create function public.save_customer_profile(
  p_name text,
  p_phone text,
  p_birth_date date,
  p_photo_path text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_photo text;
begin
  perform clientuyo_private.verified_customer_email();
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100
    or (p_phone is not null and char_length(btrim(p_phone)) > 40)
    or p_birth_date > current_date
    or (p_photo_path is not null and split_part(p_photo_path, '/', 1) <> auth.uid()::text)
    then
    raise exception 'Invalid customer profile' using errcode = '22023';
  end if;
  select photo_path into existing_photo from clientuyo_private.customer_profiles where user_id = auth.uid();
  insert into clientuyo_private.customer_profiles (user_id, name, phone, birth_date, photo_path)
  values (auth.uid(), btrim(p_name), nullif(btrim(p_phone), ''), p_birth_date, coalesce(p_photo_path, existing_photo))
  on conflict (user_id) do update
  set name = excluded.name,
      phone = excluded.phone,
      birth_date = excluded.birth_date,
      photo_path = coalesce(p_photo_path, clientuyo_private.customer_profiles.photo_path);
end;
$$;
revoke all on function public.save_customer_profile(text, text, date, text) from public, anon, authenticated;
grant execute on function public.save_customer_profile(text, text, date, text) to authenticated;

commit;
