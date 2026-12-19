begin;

do $$
declare
  target_id uuid;
  matches integer;
begin
  select count(*) into matches from public.businesses where name = 'PruebaNegocio';
  if matches <> 1 then
    raise exception 'Se necesita exactamente un negocio llamado PruebaNegocio; encontrados: %', matches;
  end if;
  select id into target_id from public.businesses where name = 'PruebaNegocio';

  insert into public.test_customers (business_id, fixture_key, name) values
    (target_id, 'ana', 'Ana Ejemplo'),
    (target_id, 'luis', 'Luis Ejemplo'),
    (target_id, 'maria', 'María Ejemplo')
  on conflict (business_id, fixture_key) do nothing;

  insert into public.test_visits (business_id, customer_id, fixture_key, visit_date, spend)
  select target_id, c.id, v.fixture_key, current_date - v.days_ago, v.spend
  from (values
    ('ana', 'ana-1', 1, 18.00::numeric),
    ('ana', 'ana-2', 7, 12.00::numeric),
    ('luis', 'luis-1', 3, 15.00::numeric),
    ('maria', 'maria-1', 14, 8.00::numeric)
  ) as v(customer_key, fixture_key, days_ago, spend)
  join public.test_customers c on c.business_id = target_id and c.fixture_key = v.customer_key
  on conflict (business_id, fixture_key) do nothing;

  insert into public.test_rewards (business_id, fixture_key, name, points_required)
  values (target_id, 'reward-1', 'Café gratis', 20)
  on conflict (business_id, fixture_key) do nothing;

  insert into public.test_campaigns (business_id, fixture_key, name, description)
  values (target_id, 'campaign-1', 'Te echamos de menos', 'Borrador de ejemplo para clientes que llevan tiempo sin visitar el negocio.')
  on conflict (business_id, fixture_key) do nothing;
end;
$$;

commit;
