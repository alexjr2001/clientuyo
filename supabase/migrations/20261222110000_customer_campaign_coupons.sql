begin;

create function public.get_my_campaign_coupons()
returns table (
  coupon_id uuid,
  customer_id uuid,
  business_id uuid,
  business_name text,
  campaign_type text,
  reward_description text,
  valid_from date,
  expires_at date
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
    and clientuyo_private.business_local_date(business.language, now()) between coupon.valid_from and coupon.expires_at
  order by coupon.expires_at, business.name, coupon.id;
$$;

revoke all on function public.get_my_campaign_coupons() from public, anon, authenticated;
grant execute on function public.get_my_campaign_coupons() to authenticated;

commit;
