begin;

create table public.business_campaign_settings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  campaign_type text not null check (campaign_type in ('inactivity', 'birthday', 'visit_follow_up')),
  is_active boolean not null default false,
  delay_days integer not null,
  email_subject text not null check (char_length(btrim(email_subject)) between 1 and 200),
  email_preheader text not null default '' check (char_length(email_preheader) <= 250),
  email_body text not null check (char_length(btrim(email_body)) between 1 and 5000),
  email_button_text text not null default '' check (char_length(email_button_text) <= 80),
  email_button_url text check (
    email_button_url is null
    or (char_length(email_button_url) <= 2048 and email_button_url ~* '^https://[^[:space:]]+$')
  ),
  created_at timestamptz not null default now(),
  unique (business_id, campaign_type),
  check (
    (campaign_type = 'inactivity' and delay_days between 1 and 365)
    or (campaign_type = 'birthday' and delay_days between 0 and 30)
    or (campaign_type = 'visit_follow_up' and delay_days between 0 and 365)
  )
);

alter table public.business_campaign_settings enable row level security;
revoke all on public.business_campaign_settings from public, anon, authenticated;
grant select on public.business_campaign_settings to authenticated;
grant update (
  is_active, delay_days, email_subject, email_preheader, email_body,
  email_button_text, email_button_url
) on public.business_campaign_settings to authenticated;

create policy business_campaign_settings_select on public.business_campaign_settings
for select to authenticated
using (
  (select clientuyo_private.is_platform_operator())
  or clientuyo_private.is_business_admin(business_id)
);
create policy business_campaign_settings_update on public.business_campaign_settings
for update to authenticated
using (
  (select clientuyo_private.is_platform_operator())
  or clientuyo_private.is_business_admin(business_id)
)
with check (
  (select clientuyo_private.is_platform_operator())
  or clientuyo_private.is_business_admin(business_id)
);

create function clientuyo_private.create_default_business_campaign_settings(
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
    business_id, campaign_type, delay_days, email_subject, email_preheader,
    email_body, email_button_text
  ) values
    (
      p_business_id, 'inactivity', 30,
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
      case when p_language = 'de' then 'Alles Gute zum Geburtstag, {{nombre}}!' else '¡Feliz cumpleaños, {{nombre}}!' end,
      case when p_language = 'de' then 'Wir wünschen dir einen wunderschönen Tag.' else 'Tenemos un detalle para celebrar contigo.' end,
      case when p_language = 'de'
        then E'Hallo {{nombre}},\n\nalles Gute zum Geburtstag! Wir wünschen dir einen tollen Tag und freuen uns auf deinen nächsten Besuch bei {{negocio}}.'
        else E'Hola {{nombre}},\n\n¡feliz cumpleaños! Te deseamos un día increíble y esperamos verte pronto en {{negocio}}.'
      end,
      case when p_language = 'de' then 'Feiere mit uns' else 'Celebra con nosotros' end
    ),
    (
      p_business_id, 'visit_follow_up', 1,
      case when p_language = 'de' then 'Danke für deinen Besuch, {{nombre}}!' else '¡Gracias por tu visita, {{nombre}}!' end,
      case when p_language = 'de' then 'Wir hoffen, es hat dir gefallen.' else 'Esperamos que hayas disfrutado tu visita.' end,
      case when p_language = 'de'
        then E'Hallo {{nombre}},\n\nvielen Dank für deinen Besuch bei {{negocio}}. Wir hoffen, es hat dir gefallen und freuen uns, dich bald wiederzusehen.'
        else E'Hola {{nombre}},\n\ngracias por visitar {{negocio}}. Esperamos que hayas disfrutado y que vuelvas pronto.'
      end,
      case when p_language = 'de' then 'Bis bald' else 'Volver pronto' end
    )
  on conflict (business_id, campaign_type) do nothing;
end;
$$;
revoke all on function clientuyo_private.create_default_business_campaign_settings(uuid, text) from public, anon, authenticated;

create function clientuyo_private.seed_business_campaign_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform clientuyo_private.create_default_business_campaign_settings(new.id, new.language);
  return new;
end;
$$;
revoke all on function clientuyo_private.seed_business_campaign_settings() from public, anon, authenticated;
create trigger seed_business_campaign_settings
after insert on public.businesses
for each row execute function clientuyo_private.seed_business_campaign_settings();

do $$
declare
  business record;
begin
  for business in select id, language from public.businesses loop
    perform clientuyo_private.create_default_business_campaign_settings(business.id, business.language);
  end loop;
end;
$$;

commit;
