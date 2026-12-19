begin;

create schema clientuyo_private;
revoke all on schema clientuyo_private from public, anon, authenticated;
grant usage on schema clientuyo_private to authenticated;

create table clientuyo_private.platform_operators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table clientuyo_private.platform_operators enable row level security;
revoke all on clientuyo_private.platform_operators from public, anon, authenticated;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  language text not null default 'es' check (language in ('es', 'de')),
  card_color text not null default '#28362d' check (card_color ~ '^#[0-9a-fA-F]{6}$'),
  logo_path text,
  card_image_path text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create unique index branches_business_name_idx on public.branches (business_id, lower(btrim(name)));

create table public.business_memberships (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'employee')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_memberships_user_id_idx on public.business_memberships (user_id);

create function clientuyo_private.is_platform_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from clientuyo_private.platform_operators
    where user_id = (select auth.uid())
  );
$$;

create function clientuyo_private.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_memberships
    where business_id = target_business_id and user_id = (select auth.uid())
  );
$$;

create function clientuyo_private.is_business_admin(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_memberships
    where business_id = target_business_id
      and user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function clientuyo_private.is_platform_operator() from public, anon, authenticated;
revoke all on function clientuyo_private.is_business_member(uuid) from public, anon, authenticated;
revoke all on function clientuyo_private.is_business_admin(uuid) from public, anon, authenticated;
grant execute on function clientuyo_private.is_platform_operator() to authenticated;
grant execute on function clientuyo_private.is_business_member(uuid) to authenticated;
grant execute on function clientuyo_private.is_business_admin(uuid) to authenticated;

create function clientuyo_private.restrict_business_language()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.language is distinct from old.language
    and not clientuyo_private.is_platform_operator() then
    raise exception 'Only a platform operator can change the business language'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function clientuyo_private.restrict_business_language() from public, anon, authenticated;
create trigger restrict_business_language
  before update on public.businesses
  for each row execute function clientuyo_private.restrict_business_language();

alter table public.businesses enable row level security;
alter table public.branches enable row level security;
alter table public.business_memberships enable row level security;

revoke all on public.businesses, public.branches, public.business_memberships from public, anon, authenticated;
grant select on public.businesses, public.branches, public.business_memberships to authenticated;
grant insert (name, language, card_color, logo_path, card_image_path) on public.businesses to authenticated;
grant update (name, language, card_color, logo_path, card_image_path) on public.businesses to authenticated;
grant insert (business_id, name) on public.branches to authenticated;
grant update (name) on public.branches to authenticated;
grant insert (business_id, user_id, role) on public.business_memberships to authenticated;
grant update (role) on public.business_memberships to authenticated;
grant delete on public.business_memberships to authenticated;

create policy businesses_select on public.businesses
for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(id));

create policy businesses_insert on public.businesses
for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()));

create policy businesses_update on public.businesses
for update to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(id))
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(id));

create policy branches_select on public.branches
for select to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_member(business_id));

create policy branches_insert on public.branches
for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));

create policy branches_update on public.branches
for update to authenticated
using ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id))
with check ((select clientuyo_private.is_platform_operator()) or clientuyo_private.is_business_admin(business_id));

create policy memberships_select on public.business_memberships
for select to authenticated
using (
  user_id = (select auth.uid())
  or (select clientuyo_private.is_platform_operator())
  or clientuyo_private.is_business_admin(business_id)
);

create policy memberships_insert on public.business_memberships
for insert to authenticated
with check ((select clientuyo_private.is_platform_operator()));

create policy memberships_update on public.business_memberships
for update to authenticated
using ((select clientuyo_private.is_platform_operator()))
with check ((select clientuyo_private.is_platform_operator()));

create policy memberships_delete on public.business_memberships
for delete to authenticated
using ((select clientuyo_private.is_platform_operator()));

commit;
