begin;

create table clientuyo_private.campaign_unsubscribe_tokens (
  customer_id uuid primary key references public.customers(id) on delete cascade,
  token uuid not null unique default gen_random_uuid()
);

create table clientuyo_private.campaign_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.campaign_coupons(id) on delete cascade,
  sequence integer not null check (sequence > 0),
  recipient text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'cancelled', 'attention')),
  claimed_at timestamptz,
  first_attempt_at timestamptz,
  sent_at timestamptz,
  provider_id text,
  error_message text,
  created_at timestamptz not null default now(),
  unique (coupon_id, sequence)
);

revoke all on clientuyo_private.campaign_unsubscribe_tokens, clientuyo_private.campaign_email_deliveries from public, anon, authenticated;

create function clientuyo_private.campaign_coupon_sent_or_manual(p_coupon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from clientuyo_private.campaign_email_deliveries where coupon_id = p_coupon_id
  ) or (
    exists (select 1 from clientuyo_private.campaign_email_deliveries where coupon_id = p_coupon_id and status = 'sent')
    and not coalesce((
      select (payload->>'renewed')::boolean and status <> 'sent'
      from clientuyo_private.campaign_email_deliveries
      where coupon_id = p_coupon_id order by sequence desc limit 1
    ), false)
  );
$$;
revoke all on function clientuyo_private.campaign_coupon_sent_or_manual(uuid) from public, anon, authenticated;

create or replace function public.get_my_campaign_coupons()
returns table (
  coupon_id uuid, customer_id uuid, business_id uuid, business_name text,
  campaign_type text, reward_description text, valid_from date, expires_at date
)
language sql
stable
security definer
set search_path = ''
as $$
  select coupon.id, customer.id, business.id, business.name,
    coupon.campaign_type, coupon.reward_description, coupon.valid_from, coupon.expires_at
  from public.campaign_coupons coupon
  join public.customers customer on customer.id = coupon.customer_id and customer.business_id = coupon.business_id
  join public.businesses business on business.id = coupon.business_id
  where clientuyo_private.owns_unambiguous_customer(customer.id)
    and coupon.redeemed_at is null
    and clientuyo_private.campaign_coupon_sent_or_manual(coupon.id)
    and clientuyo_private.business_local_date(business.language, now()) between coupon.valid_from and coupon.expires_at
  order by coupon.expires_at, business.name, coupon.id;
$$;

create or replace function public.get_customer_campaign_coupons(p_business_id uuid, p_customer_id uuid)
returns table (coupon_id uuid, campaign_type text, reward_description text, expires_at date)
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
    and clientuyo_private.campaign_coupon_sent_or_manual(coupon.id)
  order by coupon.expires_at, coupon.campaign_type;
end;
$$;

create function clientuyo_private.prevent_unissued_campaign_redemption()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.redeemed_at is null and new.redeemed_at is not null
    and not clientuyo_private.campaign_coupon_sent_or_manual(new.id) then
    raise exception 'Campaign coupon has not been sent' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function clientuyo_private.prevent_unissued_campaign_redemption() from public, anon, authenticated;
create trigger prevent_unissued_campaign_redemption
before update of redeemed_at on public.campaign_coupons
for each row execute function clientuyo_private.prevent_unissued_campaign_redemption();

create function public.prepare_campaign_email_deliveries()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate record;
  issued record;
  previous clientuyo_private.campaign_email_deliveries%rowtype;
  token uuid;
  coupon public.campaign_coupons%rowtype;
  sequence_number integer;
  renewed boolean;
  queued integer := 0;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Only the campaign sender can prepare deliveries' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('clientuyo:campaign-email-prepare', 0));

  for candidate in
    select customer.id as customer_id, customer.name as customer_name, customer.email,
      business.id as business_id, business.name as business_name, business.language,
      business.logo_path, business.card_image_path,
      settings.campaign_type, settings.delay_days, settings.valid_for_days,
      settings.email_subject, settings.email_preheader, settings.email_body, settings.email_button_text,
      clientuyo_private.business_local_date(business.language, now()) as today,
      activity.last_visit
    from public.business_campaign_settings settings
    join public.businesses business on business.id = settings.business_id
    join public.customers customer on customer.business_id = business.id
    cross join lateral (
      select max(visit.visit_date) as last_visit
      from public.visits visit
      where visit.business_id = business.id and visit.customer_id = customer.id
    ) activity
    where settings.is_active and customer.marketing_consent and customer.email is not null
      and 1 = (
        select count(*) from public.customers duplicate
        where duplicate.business_id = customer.business_id
          and lower(btrim(duplicate.email)) = lower(btrim(customer.email))
      )
      and (
        (settings.campaign_type = 'inactivity'
          and activity.last_visit <= clientuyo_private.business_local_date(business.language, now()) - settings.delay_days)
        or (
          settings.campaign_type = 'birthday' and customer.birth_date is not null
          and make_date(
            extract(year from clientuyo_private.business_local_date(business.language, now()) + settings.delay_days)::integer,
            extract(month from customer.birth_date)::integer,
            least(
              extract(day from customer.birth_date)::integer,
              extract(day from (
                make_date(
                  extract(year from clientuyo_private.business_local_date(business.language, now()) + settings.delay_days)::integer,
                  extract(month from customer.birth_date)::integer, 1
                ) + interval '1 month - 1 day'
              ))::integer
            )
          ) = clientuyo_private.business_local_date(business.language, now()) + settings.delay_days
        )
      )
    order by business.id, customer.id, settings.campaign_type
  loop
    select * into issued from public.issue_campaign_coupon(candidate.business_id, candidate.customer_id, candidate.campaign_type);
    select * into coupon from public.campaign_coupons where id = issued.coupon_id for update;
    if coupon.redeemed_at is not null then
      continue;
    end if;

    select * into previous from clientuyo_private.campaign_email_deliveries
    where coupon_id = coupon.id order by sequence desc limit 1;
    if found then
      if previous.status not in ('sent', 'cancelled')
        or (previous.status = 'sent' and (
          candidate.campaign_type = 'birthday'
          or clientuyo_private.business_local_date(candidate.language, previous.sent_at) > candidate.today - 15
        )) then
        continue;
      end if;
      sequence_number := previous.sequence + 1;
    else
      sequence_number := 1;
    end if;

    renewed := (candidate.campaign_type = 'inactivity' and coupon.expires_at < candidate.today)
      or coalesce(previous.status = 'cancelled' and (previous.payload->>'renewed')::boolean, false);
    if (candidate.campaign_type = 'birthday' and sequence_number = 1 and coupon.valid_from > candidate.today)
      or (candidate.campaign_type = 'inactivity' and coupon.expires_at < candidate.today) then
      update public.campaign_coupons
      set valid_from = candidate.today, expires_at = candidate.today + candidate.valid_for_days - 1
      where id = coupon.id
      returning * into coupon;
    end if;

    insert into clientuyo_private.campaign_unsubscribe_tokens (customer_id)
    values (candidate.customer_id)
    on conflict (customer_id) do nothing;
    select unsubscribe.token into token from clientuyo_private.campaign_unsubscribe_tokens unsubscribe
    where unsubscribe.customer_id = candidate.customer_id;

    insert into clientuyo_private.campaign_email_deliveries (coupon_id, sequence, recipient, payload)
    values (coupon.id, sequence_number, candidate.email, jsonb_build_object(
      'customer_name', candidate.customer_name,
      'business_name', candidate.business_name,
      'language', candidate.language,
      'logo_path', candidate.logo_path,
      'card_image_path', candidate.card_image_path,
      'campaign_type', candidate.campaign_type,
      'reward_description', coupon.reward_description,
      'expires_at', coupon.expires_at,
      'valid_for_days', candidate.valid_for_days,
      'renewed', renewed,
      'email_subject', candidate.email_subject,
      'email_preheader', candidate.email_preheader,
      'email_body', candidate.email_body,
      'email_button_text', candidate.email_button_text,
      'unsubscribe_token', token
    ));
    queued := queued + 1;
  end loop;
  return queued;
end;
$$;

create function public.claim_campaign_email_delivery()
returns table (delivery_id uuid, recipient text, payload jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  job clientuyo_private.campaign_email_deliveries%rowtype;
  coupon public.campaign_coupons%rowtype;
  customer public.customers%rowtype;
  campaign_active boolean;
  campaign_delay integer;
  local_today date;
  latest_visit date;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Only the campaign sender can claim deliveries' using errcode = '42501';
  end if;
  update clientuyo_private.campaign_email_deliveries
  set status = 'attention', error_message = 'Delivery outcome requires reconciliation'
  where status = 'sending' and first_attempt_at < now() - interval '23 hours';

  loop
    select * into job from clientuyo_private.campaign_email_deliveries
    where status = 'pending'
      or (status = 'sending' and claimed_at < now() - interval '10 minutes')
    order by created_at, id for update skip locked limit 1;
    if not found then return; end if;
    select * into coupon from public.campaign_coupons where id = job.coupon_id;
    select * into customer from public.customers where id = coupon.customer_id for update;
    select settings.is_active, settings.delay_days, clientuyo_private.business_local_date(business.language, now())
    into campaign_active, campaign_delay, local_today
    from public.business_campaign_settings settings join public.businesses business on business.id = settings.business_id
    where settings.business_id = coupon.business_id and settings.campaign_type = coupon.campaign_type;
    select max(visit.visit_date) into latest_visit from public.visits visit
    where visit.business_id = coupon.business_id and visit.customer_id = coupon.customer_id;
    if not customer.marketing_consent or customer.email is distinct from job.recipient
      or not coalesce(campaign_active, false) or coupon.redeemed_at is not null
      or local_today < coupon.valid_from
      or (local_today > coupon.expires_at and (job.status <> 'pending' or coupon.campaign_type = 'birthday'))
      or (coupon.campaign_type = 'inactivity' and (
        latest_visit is distinct from coupon.cycle_date or latest_visit > local_today - campaign_delay
      ))
      or (coupon.campaign_type = 'birthday' and (
        customer.birth_date is null or local_today < coupon.cycle_date - campaign_delay
        or make_date(
          extract(year from coupon.cycle_date)::integer,
          extract(month from customer.birth_date)::integer,
          least(
            extract(day from customer.birth_date)::integer,
            extract(day from (
              make_date(extract(year from coupon.cycle_date)::integer,
                extract(month from customer.birth_date)::integer, 1) + interval '1 month - 1 day'
            ))::integer
          )
        ) is distinct from coupon.cycle_date
      )) then
      update clientuyo_private.campaign_email_deliveries
      set status = case when job.status = 'sending' then 'attention' else 'cancelled' end,
        error_message = case when job.status = 'sending'
          then 'Delivery outcome requires reconciliation'
          else 'Customer or campaign is no longer eligible' end
      where id = job.id;
      continue;
    end if;
    if job.status = 'pending' and (
      local_today > coupon.expires_at
      or not exists (
        select 1 from clientuyo_private.campaign_email_deliveries delivery
        where delivery.coupon_id = coupon.id and delivery.status = 'sent'
      )
    ) then
      update public.campaign_coupons
      set valid_from = local_today, expires_at = local_today + (job.payload->>'valid_for_days')::integer - 1
      where id = coupon.id returning * into coupon;
      job.payload := jsonb_set(job.payload, '{expires_at}', to_jsonb(coupon.expires_at));
      job.payload := jsonb_set(job.payload, '{renewed}', 'true'::jsonb);
    end if;
    update clientuyo_private.campaign_email_deliveries
    set status = 'sending', claimed_at = now(), first_attempt_at = coalesce(first_attempt_at, now()), payload = job.payload
    where id = job.id;
    delivery_id := job.id;
    recipient := job.recipient;
    payload := job.payload;
    return next;
    return;
  end loop;
end;
$$;

create function public.complete_campaign_email_delivery(p_delivery_id uuid, p_provider_id text, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Only the campaign sender can complete deliveries' using errcode = '42501';
  end if;
  if (p_provider_id is null) = (p_error is null) then
    raise exception 'Supply either a provider ID or an error' using errcode = '22023';
  end if;
  update clientuyo_private.campaign_email_deliveries
  set status = case when p_provider_id is null then 'attention' else 'sent' end,
    provider_id = p_provider_id, sent_at = case when p_provider_id is not null then now() else null end,
    error_message = left(p_error, 500)
  where id = p_delivery_id and status = 'sending';
  if not found then
    raise exception 'Delivery is not being sent' using errcode = 'P0001';
  end if;
end;
$$;

create function public.unsubscribe_campaign_email(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Only the unsubscribe service can use tokens' using errcode = '42501';
  end if;
  update public.customers customer set marketing_consent = false
  from clientuyo_private.campaign_unsubscribe_tokens unsubscribe
  where unsubscribe.token = p_token and customer.id = unsubscribe.customer_id;
  if not found then
    raise exception 'Invalid unsubscribe token' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.prepare_campaign_email_deliveries() from public, anon, authenticated;
revoke all on function public.claim_campaign_email_delivery() from public, anon, authenticated;
revoke all on function public.complete_campaign_email_delivery(uuid, text, text) from public, anon, authenticated;
revoke all on function public.unsubscribe_campaign_email(uuid) from public, anon, authenticated;
grant execute on function public.prepare_campaign_email_deliveries() to service_role;
grant execute on function public.claim_campaign_email_delivery() to service_role;
grant execute on function public.complete_campaign_email_delivery(uuid, text, text) to service_role;
grant execute on function public.unsubscribe_campaign_email(uuid) to service_role;

commit;
