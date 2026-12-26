-- Remove temp-schema resolution from the privileged status-transition function.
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
  if next_status = 'preparing' and not current_order.payment_verified then raise exception 'Verify payment before preparing this order.' using errcode = '23514'; end if;
  if next_status = 'completed' and current_order.status <> 'ready' then raise exception 'Only ready orders can be completed.' using errcode = '23514'; end if;
  update public.orders set status = next_status, updated_at = now() where orders.id = target_order_id;
end;
$$;

revoke all on function public.update_order_status(uuid, public.order_status) from public;
grant execute on function public.update_order_status(uuid, public.order_status) to authenticated;
