-- Harden the Admin/Super Admin capability matrix and close direct-table RLS gaps.

alter table public.menu_items drop constraint if exists menu_items_category_check;

-- Active staff (including blocked/deleted checks) may read all products and categories for administration.
create or replace function public.is_restaurant_staff()
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.staff_users s
    where s.user_id=auth.uid() and s.blocked=false and s.deleted_at is null
  );
$$;

drop policy if exists "Only staff can read own staff membership" on public.staff_users;
drop policy if exists "Staff can read own membership" on public.staff_users;
create policy "Staff can read own membership" on public.staff_users for select to authenticated
  using (user_id=auth.uid() and blocked=false and deleted_at is null);

drop policy if exists "Staff can read orders" on public.orders;
create policy "Staff can read orders" on public.orders for select to authenticated
  using (public.is_restaurant_staff());

drop policy if exists "Staff can read order lines" on public.order_lines;
create policy "Staff can read order lines" on public.order_lines for select to authenticated
  using (public.is_restaurant_staff());

drop policy if exists "Staff can read all menu items" on public.menu_items;
create policy "Staff can read all menu items" on public.menu_items for select to authenticated
  using (public.is_restaurant_staff());

drop policy if exists "Staff can read all categories" on public.menu_categories;
create policy "Staff can read all categories" on public.menu_categories for select to authenticated
  using (public.is_restaurant_staff());

drop policy if exists "Staff can read audit log" on public.audit_log;
create policy "Staff can read audit log" on public.audit_log for select to authenticated
  using (public.is_restaurant_staff());

create or replace function public.upsert_menu_item(payload jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare
  role_name text:=public.current_staff_role();
  item_id text:=nullif(btrim(payload->>'id'),'');
  old_price integer;
  new_price integer;
  category_name text:=btrim(payload->>'category');
begin
  perform public.require_staff();
  new_price:=(payload->>'price')::integer;
  if nullif(btrim(payload->>'name'),'') is null then raise exception 'A product name is required.' using errcode='22023'; end if;
  if category_name is null or not exists(select 1 from public.menu_categories c where c.name=category_name and c.is_active) then
    raise exception 'Choose an active product category.' using errcode='22023';
  end if;
  if new_price is null then raise exception 'A product price is required.' using errcode='22023'; end if;
  if item_id is not null then
    select price into old_price from public.menu_items where id=item_id;
    if not found then raise exception 'Product not found.' using errcode='P0002'; end if;
  end if;
  if role_name='super_admin' then
    if item_id is null then
      if new_price<>0 or coalesce((payload->>'is_active')::boolean,false) then
        raise exception 'Super Admin can only create inactive draft products; an Admin must set the price and activate it.' using errcode='42501';
      end if;
    elsif old_price<>new_price then
        raise exception 'Super Admin is view-only for product prices.' using errcode='42501';
      end if;
  elsif new_price<=0 then
    raise exception 'A positive price is required.' using errcode='22023'; end if;
  if item_id is null then item_id:=coalesce(nullif(btrim(payload->>'id'),''),lower(regexp_replace(gen_random_uuid()::text,'-','','g'))); end if;
  insert into public.menu_items(id,name,category,price,description,note,availability,image,is_active,sort_order)
  values(item_id,btrim(payload->>'name'),category_name,coalesce(new_price,0),coalesce(payload->>'description',''),coalesce(payload->>'note',''),coalesce(payload->>'availability','Available'),coalesce(payload->>'image',''),coalesce((payload->>'is_active')::boolean,true),coalesce((payload->>'sort_order')::integer,0))
  on conflict(id) do update set name=excluded.name,category=excluded.category,price=excluded.price,description=excluded.description,note=excluded.note,availability=excluded.availability,image=excluded.image,is_active=excluded.is_active,sort_order=excluded.sort_order,updated_at=now();
  perform public.write_audit(case when old_price is null then 'product_created' else 'product_updated' end,'menu_item',item_id,jsonb_build_object('category',category_name,'availability',payload->>'availability'));
  return item_id;
end; $$;

create or replace function public.delete_menu_category(target_id text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.require_super_admin();
  update public.menu_categories set is_active=false,updated_at=now() where id=target_id;
  if not found then raise exception 'Category not found.' using errcode='P0002'; end if;
  perform public.write_audit('category_deleted','category',target_id,'{}'::jsonb);
end; $$;

-- Add audit entries for order workflow operations.
create or replace function public.update_order_status(target_order_id uuid, next_status public.order_status)
returns void language plpgsql volatile security definer set search_path='' as $$
declare current_order public.orders%rowtype;
begin
  perform public.require_staff();
  select * into current_order from public.orders where id=target_order_id for update;
  if not found then raise exception 'Order not found.' using errcode='P0002'; end if;
  if next_status='payment_received' then
    if current_order.status <> 'confirmed' then raise exception 'Only confirmed orders can be marked paid.' using errcode='23514'; end if;
    update public.orders set status='payment_received',payment_verified=true,updated_at=now() where id=target_order_id;
  else
    if next_status='confirmed' and current_order.status <> 'pending' then raise exception 'Only new orders can be confirmed.' using errcode='23514'; end if;
    if next_status='preparing' and (not current_order.payment_verified or current_order.status <> 'payment_received') then raise exception 'Mark payment received before starting preparation.' using errcode='23514'; end if;
    if next_status='ready' and current_order.status <> 'preparing' then raise exception 'Only preparing orders can be marked ready.' using errcode='23514'; end if;
    if next_status='completed' and current_order.status <> 'ready' then raise exception 'Only ready orders can be completed.' using errcode='23514'; end if;
    if next_status='cancelled' and current_order.status in ('completed','cancelled') then raise exception 'This order can no longer be cancelled.' using errcode='23514'; end if;
    update public.orders set status=next_status,updated_at=now() where id=target_order_id;
  end if;
  perform public.write_audit('order_status_changed','order',target_order_id::text,jsonb_build_object('from',current_order.status,'to',next_status));
end; $$;

create or replace function public.set_order_payment_verification(target_order_id uuid, is_verified boolean)
returns void language plpgsql volatile security definer set search_path='' as $$
begin
  perform public.require_staff();
  if not is_verified and exists(select 1 from public.orders where id=target_order_id and status in ('payment_received','preparing','ready','completed')) then
    raise exception 'Payment verification cannot be reversed after payment has been recorded.' using errcode='23514';
  end if;
  update public.orders set payment_verified=is_verified,updated_at=now() where id=target_order_id;
  if not found then raise exception 'Order not found.' using errcode='P0002'; end if;
  perform public.write_audit('order_payment_verification_changed','order',target_order_id::text,jsonb_build_object('payment_verified',is_verified));
end; $$;

create or replace function public.export_all_data()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform public.require_super_admin();
  result:=jsonb_build_object(
    'orders',(select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc),'[]'::jsonb) from public.orders o),
    'order_lines',(select coalesce(jsonb_agg(to_jsonb(l)),'[]'::jsonb) from public.order_lines l),
    'menu_items',(select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) from public.menu_items m),
    'categories',(select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) from public.menu_categories c),
    'audit_log',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from public.audit_log a));
  perform public.write_audit('all_data_exported','export',null,jsonb_build_object('format','csv'));
  return result;
end; $$;

revoke all on function public.delete_menu_category(text),public.update_order_status(uuid,public.order_status),public.set_order_payment_verification(uuid,boolean),public.export_all_data() from public,anon;
grant execute on function public.delete_menu_category(text),public.update_order_status(uuid,public.order_status),public.set_order_payment_verification(uuid,boolean),public.export_all_data() to authenticated;
