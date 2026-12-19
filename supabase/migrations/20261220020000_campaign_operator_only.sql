begin;

drop policy campaigns_insert on public.campaigns;
create policy campaigns_insert on public.campaigns for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()));

commit;
