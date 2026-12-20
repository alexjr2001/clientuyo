begin;

drop policy visit_reward_programs_insert on public.visit_reward_programs;
create policy visit_reward_programs_insert on public.visit_reward_programs for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()));
grant update (name, visits_required) on public.visit_reward_programs to authenticated;
create policy visit_reward_programs_update on public.visit_reward_programs for update to authenticated
using ((select clientuyo_private.is_platform_operator()))
with check ((select clientuyo_private.is_platform_operator()));

grant update (name, points_required) on public.rewards to authenticated;
create policy rewards_update on public.rewards for update to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id))
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));

create function clientuyo_private.create_default_visit_reward()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.visit_reward_programs (business_id, name, visits_required)
  values (new.id, 'Café gratis', 10);
  return new;
end;
$$;
revoke all on function clientuyo_private.create_default_visit_reward() from public, anon, authenticated;
create trigger create_default_visit_reward
after insert on public.businesses
for each row execute function clientuyo_private.create_default_visit_reward();

commit;
