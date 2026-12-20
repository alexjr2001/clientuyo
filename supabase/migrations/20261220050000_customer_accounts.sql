begin;

create table clientuyo_private.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  phone text check (phone is null or char_length(phone) <= 40),
  birth_date date
);
alter table clientuyo_private.customer_profiles enable row level security;
revoke all on clientuyo_private.customer_profiles from public, anon, authenticated;

create function clientuyo_private.verified_customer_email()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result text;
begin
  select lower(btrim(u.email)) into result
  from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null and u.email is not null;
  if result is null or result = '' then
    raise exception 'A verified email is required' using errcode = '42501';
  end if;
  return result;
end;
$$;
revoke all on function clientuyo_private.verified_customer_email() from public, anon, authenticated;

create index customers_business_normalized_email_idx
  on public.customers (business_id, lower(btrim(email))) where email is not null;

create function clientuyo_private.prevent_duplicate_customer_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.business_id::text || ':' || lower(btrim(new.email)), 0)
    );
    if exists (
      select 1 from public.customers c
      where c.business_id = new.business_id and lower(btrim(c.email)) = lower(btrim(new.email))
        and c.id <> new.id
    ) then
      raise exception 'A customer with this email already exists in this business' using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function clientuyo_private.prevent_duplicate_customer_email() from public, anon, authenticated;
create trigger prevent_duplicate_customer_email
before insert or update of business_id, email on public.customers
for each row execute function clientuyo_private.prevent_duplicate_customer_email();

create function clientuyo_private.owns_unambiguous_customer(p_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.customers c
    where c.id = p_customer_id
      and lower(btrim(c.email)) = clientuyo_private.verified_customer_email()
      and 1 = (
        select count(*) from public.customers other
        where other.business_id = c.business_id
          and lower(btrim(other.email)) = clientuyo_private.verified_customer_email()
      )
  );
$$;
revoke all on function clientuyo_private.owns_unambiguous_customer(uuid) from public, anon, authenticated;

create function public.get_customer_account()
returns table (name text, phone text, birth_date date, ambiguous_businesses bigint)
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

create function public.save_customer_profile(p_name text, p_phone text, p_birth_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform clientuyo_private.verified_customer_email();
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100
    or (p_phone is not null and char_length(btrim(p_phone)) > 40)
    or p_birth_date > current_date then
    raise exception 'Invalid customer profile' using errcode = '22023';
  end if;
  insert into clientuyo_private.customer_profiles (user_id, name, phone, birth_date)
  values (auth.uid(), btrim(p_name), nullif(btrim(p_phone), ''), p_birth_date)
  on conflict (user_id) do update
  set name = excluded.name, phone = excluded.phone, birth_date = excluded.birth_date;
end;
$$;

create function public.get_registration_business(p_business_id uuid)
returns table (id uuid, name text, language text, card_color text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.name, b.language, b.card_color from public.businesses b where b.id = p_business_id;
$$;

create function public.register_customer_for_business(p_business_id uuid, p_marketing_consent boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  verified_email text;
  profile clientuyo_private.customer_profiles%rowtype;
  existing_count bigint;
  existing_id uuid;
begin
  verified_email := clientuyo_private.verified_customer_email();
  if p_marketing_consent is null then
    raise exception 'Consent must be specified' using errcode = '22023';
  end if;
  select * into profile from clientuyo_private.customer_profiles where user_id = auth.uid();
  if not found or not exists (select 1 from public.businesses where id = p_business_id) then
    raise exception 'Profile or business not found' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_business_id::text || ':' || verified_email, 0));
  select count(*), min(c.id::text)::uuid into existing_count, existing_id from public.customers c
  where c.business_id = p_business_id and lower(btrim(c.email)) = verified_email;
  if existing_count > 1 then
    raise exception 'Duplicate customer records need review' using errcode = 'P0001';
  elsif existing_count = 1 then
    return existing_id;
  end if;
  insert into public.customers (business_id, name, email, phone, birth_date, marketing_consent, created_by)
  values (p_business_id, profile.name, verified_email, profile.phone, profile.birth_date, p_marketing_consent, auth.uid())
  returning id into existing_id;
  return existing_id;
end;
$$;

create function public.get_my_customer_cards()
returns table (
  business_id uuid, customer_id uuid, business_name text, business_language text,
  card_color text, customer_name text, visits_total bigint, points bigint, last_visit date,
  reward_name text, visits_required integer, rewards_available bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, c.id, b.name, b.language, b.card_color, c.name,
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

create function public.get_my_customer_point_rewards(p_customer_id uuid)
returns table (reward_id uuid, reward_name text, points_required integer, points_remaining bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not clientuyo_private.owns_unambiguous_customer(p_customer_id) then
    raise exception 'Not authorized for this customer' using errcode = '42501';
  end if;
  return query
  select r.id, r.name, r.points_required,
    greatest(r.points_required - clientuyo_private.customer_point_balance(c.business_id, c.id), 0)
  from public.customers c join public.rewards r on r.business_id = c.business_id
  where c.id = p_customer_id order by r.points_required, r.name;
end;
$$;

create function public.get_my_customer_point_history(p_customer_id uuid)
returns table (reward_name text, points_spent integer, redeemed_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not clientuyo_private.owns_unambiguous_customer(p_customer_id) then
    raise exception 'Not authorized for this customer' using errcode = '42501';
  end if;
  return query
  select r.reward_name, r.points_spent, r.created_at from public.point_reward_redemptions r
  where r.customer_id = p_customer_id order by r.created_at desc limit 20;
end;
$$;

revoke all on function public.get_customer_account() from public, anon, authenticated;
revoke all on function public.save_customer_profile(text, text, date) from public, anon, authenticated;
revoke all on function public.get_registration_business(uuid) from public, anon, authenticated;
revoke all on function public.register_customer_for_business(uuid, boolean) from public, anon, authenticated;
revoke all on function public.get_my_customer_cards() from public, anon, authenticated;
revoke all on function public.get_my_customer_point_rewards(uuid) from public, anon, authenticated;
revoke all on function public.get_my_customer_point_history(uuid) from public, anon, authenticated;
grant execute on function public.get_registration_business(uuid) to anon, authenticated;
grant execute on function public.get_customer_account() to authenticated;
grant execute on function public.save_customer_profile(text, text, date) to authenticated;
grant execute on function public.register_customer_for_business(uuid, boolean) to authenticated;
grant execute on function public.get_my_customer_cards() to authenticated;
grant execute on function public.get_my_customer_point_rewards(uuid) to authenticated;
grant execute on function public.get_my_customer_point_history(uuid) to authenticated;

commit;
