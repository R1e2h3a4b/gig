-- Require a recorded reason for every cancellation and provide complete Super Admin audit export.

alter table public.menu_items drop constraint if exists menu_items_price_check;
alter table public.menu_items
  add constraint menu_items_valid_price_check
  check (price >= 0 and (price > 0 or not is_active));

create or replace function public.set_menu_item_availability(target_id text, available boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_staff();
  if available and exists (
    select 1 from public.menu_items where id = target_id and price <= 0
  ) then
    raise exception 'An Admin must set a positive price before this product can be made available.' using errcode = '23514';
  end if;
  update public.menu_items
  set is_active = available,
      availability = case when available then coalesce(availability, 'Available') else 'Available' end,
      updated_at = now()
  where id = target_id;
  if not found then
    raise exception 'Product not found.' using errcode = 'P0002';
  end if;
  perform public.write_audit('product_availability_changed', 'menu_item', target_id, jsonb_build_object('is_active', available));
end;
$$;

create or replace function public.update_order_status(target_order_id uuid, next_status public.order_status)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  current_order public.orders%rowtype;
begin
  perform public.require_staff();
  if next_status = 'cancelled' then
    raise exception 'Use cancel_order and provide a cancellation reason.' using errcode = '22023';
  end if;

  select * into current_order
  from public.orders
  where id = target_order_id
  for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;

  if current_order.status = 'pending' and next_status <> 'confirmed' then
    raise exception 'Only new orders can be confirmed.' using errcode = '23514';
  elsif current_order.status = 'confirmed' and next_status <> 'payment_received' then
    raise exception 'Only confirmed orders can be marked paid.' using errcode = '23514';
  elsif current_order.status = 'payment_received' and next_status <> 'preparing' then
    raise exception 'Only paid orders can enter preparation.' using errcode = '23514';
  elsif current_order.status = 'preparing' and next_status <> 'ready' then
    raise exception 'Only preparing orders can be marked ready.' using errcode = '23514';
  elsif current_order.status = 'ready' and next_status <> 'completed' then
    raise exception 'Only ready orders can be completed.' using errcode = '23514';
  else
    raise exception 'This order is already in a terminal state.' using errcode = '23514';
  end if;

  update public.orders
  set status = next_status,
      payment_verified = case when next_status = 'payment_received' then true else payment_verified end,
      updated_at = now()
  where id = target_order_id;

  perform public.write_audit(
    'order_status_changed',
    'order',
    target_order_id::text,
    jsonb_build_object('from', current_order.status, 'to', next_status)
  );
end;
$$;

create or replace function public.export_audit_log()
returns setof public.audit_log
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_super_admin();
  return query
    select * from public.audit_log a order by a.created_at desc, a.id desc;
end;
$$;

create or replace function public.get_admin_reports(range_name text default 'today')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  report jsonb;
begin
  perform public.require_staff();
  if range_name = 'today' then
    select jsonb_build_object(
      'range', 'today',
      'orders', count(*),
      'revenue', coalesce(sum(total) filter (where status = 'completed'), 0),
      'pending', count(*) filter (where status = 'pending'),
      'completed', count(*) filter (where status = 'completed'),
      'cancelled', count(*) filter (where status = 'cancelled'),
      'by_status', coalesce((
        select jsonb_object_agg(status, status_count)
        from (
          select status, count(*) as status_count
          from public.orders
          where created_at >= date_trunc('day', now())
          group by status
        ) daily_status
      ), '{}'::jsonb)
    ) into report
    from public.orders
    where created_at >= date_trunc('day', now());
  else
    select jsonb_build_object(
      'range', 'history',
      'orders', count(*),
      'revenue', coalesce(sum(total) filter (where status = 'completed'), 0),
      'by_status', coalesce((
        select jsonb_object_agg(status, status_count)
        from (
          select status, count(*) as status_count
          from public.orders
          group by status
        ) history_status
      ), '{}'::jsonb)
    ) into report
    from public.orders;
  end if;
  return report;
end;
$$;

revoke all on function public.export_audit_log() from public, anon;
grant execute on function public.export_audit_log() to authenticated;
