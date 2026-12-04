-- Supabase's advisor flags public.menu_items_public as a Security Definer View (lint 0010, ERROR).
-- The view ran as its owner on purpose (20261014135536): anon cannot read public.menu_items at all,
-- and the view is the only window onto it, showing available dishes only and blanking prices of
-- categories with show_prices = false.
--
-- Keep that window, but move the elevated read into a function in a schema PostgREST does not
-- expose (`private` is not in [api].schemas), and make the view itself security_invoker. Anon can
-- then reach the rows only through this one query: it cannot call the function by URL, cannot read
-- menu_items, and the view's columns and types stay exactly as they were, so the site and
-- database.types.ts are unchanged.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create or replace function private.menu_items_public()
returns table (
  id uuid,
  category_id uuid,
  name text,
  subtitle text,
  description text,
  description_es text,
  description_en text,
  price_label text,
  is_available boolean,
  is_featured boolean,
  sort_order integer,
  is_preorderable boolean,
  preorder_unit text,
  created_at timestamptz,
  updated_at timestamptz,
  category_label text,
  category_sort integer,
  preorder_step integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.category_id, i.name, i.subtitle, i.description, i.description_es, i.description_en,
         case when coalesce(c.show_prices, true) or i.is_preorderable then i.price_label end,
         i.is_available, i.is_featured, i.sort_order, i.is_preorderable, i.preorder_unit,
         i.created_at, i.updated_at, c.label, c.sort_order, i.preorder_step
    from public.menu_items i
    left join public.menu_categories c on c.id = i.category_id
   where i.is_available
$$;

revoke all on function private.menu_items_public() from public;
grant execute on function private.menu_items_public() to anon, authenticated, service_role;

create or replace view public.menu_items_public with (security_invoker = true) as
select * from private.menu_items_public();

revoke all on public.menu_items_public from public, anon, authenticated;
grant select on public.menu_items_public to anon, authenticated, service_role;
