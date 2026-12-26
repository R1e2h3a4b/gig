create or replace function public.update_order_status(target_order_id uuid, next_status public.order_status)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
declare current_order public.orders%rowtype;
begin
  if not public.is_restaurant_staff() then raise exception 'Staff access required.' using errcode = '42501'; end if;
  select * into current_order from public.orders where orders.id = target_order_id for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
  if next_status = 'payment_received' then
    if current_order.status <> 'confirmed' then raise exception 'Only confirmed orders can be marked paid.' using errcode = '23514'; end if;
    update public.orders set status = next_status, payment_verified = true, updated_at = now() where orders.id = target_order_id;
    return;
  end if;
  if next_status = 'confirmed' and current_order.status <> 'pending' then raise exception 'Only new orders can be confirmed.' using errcode = '23514'; end if;
  if next_status = 'preparing' and (not current_order.payment_verified or current_order.status <> 'payment_received') then raise exception 'Mark payment received before starting preparation.' using errcode = '23514'; end if;
  if next_status = 'ready' and current_order.status <> 'preparing' then raise exception 'Only preparing orders can be marked ready.' using errcode = '23514'; end if;
  if next_status = 'completed' and current_order.status <> 'ready' then raise exception 'Only ready orders can be completed.' using errcode = '23514'; end if;
  if next_status = 'cancelled' and current_order.status in ('completed', 'cancelled') then raise exception 'This order can no longer be cancelled.' using errcode = '23514'; end if;
  update public.orders set status = next_status, updated_at = now() where orders.id = target_order_id;
end;
$$;

revoke all on function public.update_order_status(uuid, public.order_status) from public;
grant execute on function public.update_order_status(uuid, public.order_status) to authenticated;

create or replace function public.set_order_payment_verification(target_order_id uuid, is_verified boolean)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_restaurant_staff() then raise exception 'Staff access required.' using errcode = '42501'; end if;
  if not is_verified and exists (select 1 from public.orders where id = target_order_id and status in ('payment_received', 'preparing', 'ready', 'completed')) then raise exception 'Payment verification cannot be reversed after payment has been recorded.' using errcode = '23514'; end if;
  update public.orders set payment_verified = is_verified, updated_at = now() where id = target_order_id;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function public.set_order_payment_verification(uuid, boolean) from public;
grant execute on function public.set_order_payment_verification(uuid, boolean) to authenticated;
