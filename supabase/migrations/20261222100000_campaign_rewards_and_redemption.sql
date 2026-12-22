begin;

alter table public.business_campaign_settings
  add column reward_description text not null default 'Premio especial' check (
    char_length(btrim(reward_description)) between 1 and 300
  ),
  add column valid_for_days integer not null default 14;

update public.business_campaign_settings settings
set reward_description = case
  when settings.campaign_type = 'birthday' and business.language = 'de' then 'Geburtstagsgeschenk'
  when settings.campaign_type = 'birthday' then 'Detalle de cumpleaños'
  when business.language = 'de' then 'Besonderes Geschenk für deine Rückkehr'
  else 'Premio especial por volver'
end,
valid_for_days = case when settings.campaign_type = 'birthday' then 7 else 14 end
from public.businesses business
where business.id = settings.business_id;

alter table public.business_campaign_settings
  drop constraint business_campaign_settings_campaign_type_check;
delete from public.business_campaign_settings where campaign_type = 'visit_follow_up';
alter table public.business_campaign_settings
  add constraint business_campaign_settings_campaign_type_check
    check (campaign_type in ('inactivity', 'birthday')),
  add constraint business_campaign_settings_valid_for_days_check
    check (
      (campaign_type = 'inactivity' and valid_for_days between 1 and 90)
      or (campaign_type = 'birthday' and valid_for_days between 1 and 31)
    );

grant update (reward_description, valid_for_days)
  on public.business_campaign_settings to authenticated;

create or replace function clientuyo_private.create_default_business_campaign_settings(
  p_business_id uuid,
  p_language text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.business_campaign_settings (
    business_id, campaign_type, delay_days, reward_description, valid_for_days,
    email_subject, email_preheader, email_body, email_button_text
  ) values
    (
      p_business_id, 'inactivity', 30,
      case when p_language = 'de' then 'Besonderes Geschenk für deine Rückkehr' else 'Premio especial por volver' end,
      14,
      case when p_language = 'de' then 'Wir vermissen dich, {{nombre}}' else 'Te extrañamos, {{nombre}}' end,
      case when p_language = 'de' then 'Komm bald wieder vorbei.' else 'Vuelve a visitarnos pronto.' end,
      case when p_language = 'de'
        then E'Hallo {{nombre}},\n\nwir haben dich schon länger nicht bei {{negocio}} gesehen. Wir würden uns freuen, dich bald wiederzusehen!'
        else E'Hola {{nombre}},\n\nHace tiempo que no te vemos en {{negocio}}. Nos encantaría recibirte de nuevo. ¡Te esperamos!'
      end,
      case when p_language = 'de' then 'Besuche uns' else 'Visítanos' end
    ),
    (
      p_business_id, 'birthday', 0,
      case when p_language = 'de' then 'Geburtstagsgeschenk' else 'Detalle de cumpleaños' end,
      7,
      case when p_language = 'de' then 'Alles Gute zum Geburtstag, {{nombre}}!' else '¡Feliz cumpleaños, {{nombre}}!' end,
      case when p_language = 'de' then 'Wir wünschen dir einen wunderschönen Tag.' else 'Tenemos un detalle para celebrar contigo.' end,
      case when p_language = 'de'
        then E'Hallo {{nombre}},\n\nalles Gute zum Geburtstag! Wir wünschen dir einen tollen Tag und freuen uns auf deinen nächsten Besuch bei {{negocio}}.'
        else E'Hola {{nombre}},\n\n¡feliz cumpleaños! Te deseamos un día increíble y esperamos verte pronto en {{negocio}}.'
      end,
      case when p_language = 'de' then 'Feiere mit uns' else 'Celebra con nosotros' end
    )
  on conflict (business_id, campaign_type) do nothing;
end;
$$;
revoke all on function clientuyo_private.create_default_business_campaign_settings(uuid, text) from public, anon, authenticated;

alter table public.visits
  add constraint visits_id_business_customer_unique unique (id, business_id, customer_id);

create table public.campaign_coupons (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  campaign_type text not null check (campaign_type in ('inactivity', 'birthday')),
  cycle_date date not null,
  reward_description text not null check (char_length(btrim(reward_description)) between 1 and 300),
  issued_at timestamptz not null default now(),
  valid_from date not null,
  expires_at date not null,
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_branch_id uuid,
  visit_id uuid,
  unique (business_id, customer_id, campaign_type, cycle_date),
  foreign key (customer_id, business_id) references public.customers(id, business_id) on delete cascade,
  foreign key (redeemed_branch_id, business_id) references public.branches(id, business_id),
  foreign key (visit_id, business_id, customer_id) references public.visits(id, business_id, customer_id),
  check (expires_at >= valid_from),
  check (
    (redeemed_at is null and redeemed_branch_id is null and visit_id is null)
    or (redeemed_at is not null and redeemed_branch_id is not null and visit_id is not null)
  )
);
create index campaign_coupons_customer_available_idx
  on public.campaign_coupons (business_id, customer_id, expires_at)
  where redeemed_at is null;

alter table public.campaign_coupons enable row level security;
revoke all on public.campaign_coupons from public, anon, authenticated;

create function public.issue_campaign_coupon(
  p_business_id uuid,
  p_customer_id uuid,
  p_campaign_type text
)
returns table (coupon_id uuid, reward_description text, valid_from date, expires_at date, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign public.business_campaign_settings%rowtype;
  customer_record public.customers%rowtype;
  business_language text;
  today date;
  campaign_cycle_date date;
  last_visit date;
  birthday_date date;
  month_start date;
  birthday_year integer;
  birthday_month integer;
  birthday_day integer;
  new_coupon_id uuid;
begin
  if auth.role() is distinct from 'service_role'
    and (auth.uid() is null or not clientuyo_private.is_platform_operator()) then
    raise exception 'Only the platform operator or campaign sender can issue coupons' using errcode = '42501';
  end if;
  if p_campaign_type is null or p_campaign_type not in ('inactivity', 'birthday') then
    raise exception 'Invalid campaign type' using errcode = '22023';
  end if;

  select * into campaign from public.business_campaign_settings settings
  where settings.business_id = p_business_id and settings.campaign_type = p_campaign_type;
  if not found or not campaign.is_active then
    raise exception 'Campaign is inactive' using errcode = 'P0001';
  end if;
  select language into business_language from public.businesses where id = p_business_id;
  if not found then
    raise exception 'Business not found' using errcode = '22023';
  end if;
  perform 1 from public.customers
  where id = p_customer_id and business_id = p_business_id
  for update;
  if not found then
    raise exception 'Customer not found in this business' using errcode = '22023';
  end if;
  select * into customer_record from public.customers
  where id = p_customer_id and business_id = p_business_id;
  if not customer_record.marketing_consent or customer_record.email is null or btrim(customer_record.email) = '' then
    raise exception 'Customer has no marketing consent or email' using errcode = 'P0001';
  end if;

  today := clientuyo_private.business_local_date(business_language, now());
  if p_campaign_type = 'inactivity' then
    select max(visit_date) into last_visit from public.visits
    where business_id = p_business_id and customer_id = p_customer_id;
    if last_visit is null or last_visit > today - campaign.delay_days then
      raise exception 'Customer has not reached the inactivity threshold' using errcode = 'P0001';
    end if;
    campaign_cycle_date := last_visit;
    valid_from := today;
    expires_at := today + campaign.valid_for_days - 1;
  else
    if customer_record.birth_date is null then
      raise exception 'Customer birth date is not available' using errcode = 'P0001';
    end if;
    birthday_year := extract(year from today)::integer;
    birthday_month := extract(month from customer_record.birth_date)::integer;
    birthday_day := extract(day from customer_record.birth_date)::integer;
    month_start := make_date(birthday_year, birthday_month, 1);
    birthday_date := make_date(
      birthday_year,
      birthday_month,
      least(birthday_day, extract(day from (month_start + interval '1 month - 1 day'))::integer)
    );
    if birthday_date < today then
      birthday_year := birthday_year + 1;
      month_start := make_date(birthday_year, birthday_month, 1);
      birthday_date := make_date(
        birthday_year,
        birthday_month,
        least(birthday_day, extract(day from (month_start + interval '1 month - 1 day'))::integer)
      );
    end if;
    if birthday_date - today <> campaign.delay_days then
      raise exception 'Birthday campaign is not due' using errcode = 'P0001';
    end if;
    campaign_cycle_date := birthday_date;
    valid_from := birthday_date;
    expires_at := birthday_date + campaign.valid_for_days - 1;
  end if;

  insert into public.campaign_coupons (
    business_id, customer_id, campaign_type, cycle_date, reward_description, valid_from, expires_at
  ) values (
    p_business_id, p_customer_id, p_campaign_type, campaign_cycle_date,
    campaign.reward_description, valid_from, expires_at
  )
  on conflict (business_id, customer_id, campaign_type, cycle_date) do nothing
  returning id into new_coupon_id;

  created := new_coupon_id is not null;
  select coupon.id, coupon.reward_description, coupon.valid_from, coupon.expires_at
  into coupon_id, reward_description, valid_from, expires_at
  from public.campaign_coupons coupon
  where coupon.business_id = p_business_id and coupon.customer_id = p_customer_id
    and coupon.campaign_type = p_campaign_type and coupon.cycle_date = campaign_cycle_date;
  return next;
end;
$$;

create function public.get_customer_campaign_coupons(p_business_id uuid, p_customer_id uuid)
returns table (
  coupon_id uuid,
  campaign_type text,
  reward_description text,
  expires_at date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  business_language text;
  today date;
begin
  if auth.uid() is null or not (
    clientuyo_private.is_platform_operator() or clientuyo_private.is_business_member(p_business_id)
  ) then
    raise exception 'Not authorized for this business' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.customers where id = p_customer_id and business_id = p_business_id
  ) then
    raise exception 'Customer not found in this business' using errcode = '22023';
  end if;
  select language into business_language from public.businesses where id = p_business_id;
  today := clientuyo_private.business_local_date(business_language, now());
  return query
  select coupon.id, coupon.campaign_type, coupon.reward_description, coupon.expires_at
  from public.campaign_coupons coupon
  where coupon.business_id = p_business_id and coupon.customer_id = p_customer_id
    and coupon.redeemed_at is null and today between coupon.valid_from and coupon.expires_at
  order by coupon.expires_at, coupon.campaign_type;
end;
$$;

drop function public.register_visit(uuid, uuid, uuid, numeric);
create function public.register_visit(
  p_business_id uuid,
  p_customer_id uuid,
  p_branch_id uuid,
  p_spend numeric,
  p_campaign_coupon_id uuid default null
)
returns table (visit_id uuid, points integer, campaign_reward_description text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  business_language text;
  local_date date;
  new_visit public.visits%rowtype;
  selected_coupon public.campaign_coupons%rowtype;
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
  if not exists (select 1 from public.branches where id = p_branch_id and business_id = p_business_id) then
    raise exception 'Branch does not belong to this business' using errcode = '22023';
  end if;
  perform 1 from public.customers where id = p_customer_id and business_id = p_business_id for update;
  if not found then
    raise exception 'Customer does not belong to this business' using errcode = '22023';
  end if;

  local_date := clientuyo_private.business_local_date(business_language, now());
  campaign_reward_description := null;
  if p_campaign_coupon_id is not null then
    select * into selected_coupon from public.campaign_coupons coupon
    where coupon.id = p_campaign_coupon_id
      and coupon.business_id = p_business_id and coupon.customer_id = p_customer_id
    for update;
    if not found or selected_coupon.redeemed_at is not null
      or local_date not between selected_coupon.valid_from and selected_coupon.expires_at then
      raise exception 'Campaign coupon is invalid, expired or already redeemed' using errcode = 'P0001';
    end if;
  end if;

  insert into public.visits (business_id, customer_id, branch_id, visit_date, spend, recorded_by)
  values (p_business_id, p_customer_id, p_branch_id, local_date, p_spend, auth.uid())
  returning * into new_visit;
  if p_campaign_coupon_id is not null and new_visit.created_at < selected_coupon.issued_at then
    raise exception 'The visit occurred before the campaign coupon was issued' using errcode = 'P0001';
  end if;
  visit_id := new_visit.id;
  points := new_visit.points;

  if p_campaign_coupon_id is not null then
    update public.campaign_coupons coupon
    set redeemed_at = now(), redeemed_by = auth.uid(),
      redeemed_branch_id = p_branch_id, visit_id = new_visit.id
    where coupon.id = p_campaign_coupon_id and coupon.redeemed_at is null
    returning coupon.reward_description into campaign_reward_description;
    if not found then
      raise exception 'Campaign coupon was already redeemed' using errcode = 'P0001';
    end if;
  end if;

  return next;
end;
$$;

revoke all on function public.issue_campaign_coupon(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.get_customer_campaign_coupons(uuid, uuid) from public, anon, authenticated;
revoke all on function public.register_visit(uuid, uuid, uuid, numeric, uuid) from public, anon, authenticated;
grant execute on function public.issue_campaign_coupon(uuid, uuid, text) to authenticated;
grant execute on function public.issue_campaign_coupon(uuid, uuid, text) to service_role;
grant execute on function public.get_customer_campaign_coupons(uuid, uuid) to authenticated;
grant execute on function public.register_visit(uuid, uuid, uuid, numeric, uuid) to authenticated;

commit;
