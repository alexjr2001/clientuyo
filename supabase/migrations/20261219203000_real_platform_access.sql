begin;

create function public.current_user_is_operator()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select clientuyo_private.is_platform_operator();
$$;

create function public.create_business_with_branch(
  p_name text,
  p_language text,
  p_card_color text,
  p_branch_name text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_business_id uuid;
begin
  insert into public.businesses (name, language, card_color)
  values (btrim(p_name), p_language, p_card_color)
  returning id into new_business_id;

  insert into public.branches (business_id, name)
  values (new_business_id, btrim(p_branch_name));

  return new_business_id;
end;
$$;

revoke all on function public.current_user_is_operator() from public, anon, authenticated;
revoke all on function public.create_business_with_branch(text, text, text, text) from public, anon, authenticated;
grant execute on function public.current_user_is_operator() to authenticated;
grant execute on function public.create_business_with_branch(text, text, text, text) to authenticated;

commit;
