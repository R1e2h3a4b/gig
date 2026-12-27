-- Operational hardening for shop suspension, subscription expiry, and cancellation reasons.

create or replace function public.create_customer_order(order_payload jsonb)
returns table(id uuid, order_number text, access_token uuid)
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  new_order_id uuid;
  new_order_number bigint;
  new_access_token uuid;
  current_subtotal integer := 0;
  delivery_fee_value integer := 0;
  max_total integer := 500;
  requested_type public.order_type;
  requested_payment public.payment_method;
  requested_address text;
  requested_name text;
  requested_phone text;
  requested_payment_reference text;
  current_item_price integer;
  item_record record;
begin
  if not exists (
    select 1 from public.restaurant_profile p
    where p.id=true and p.is_active=true
      and (p.paid_until is null or p.paid_until >= now())
  ) then
    raise exception 'Ordering is currently unavailable.' using errcode='P0001';
  end if;

  if jsonb_typeof(order_payload) <> 'object' or jsonb_typeof(order_payload->'lines') <> 'array' then
    raise exception 'Invalid order details.' using errcode='22023';
  end if;
  requested_name := btrim(order_payload->>'customer_name');
  requested_phone := btrim(order_payload->>'customer_phone');
  if requested_name is null or char_length(requested_name) not between 1 and 120 then
    raise exception 'Enter a valid customer name.' using errcode='22023';
  end if;
  if requested_phone is null or requested_phone !~ '^\+?[0-9 ()-]{8,24}$' then
    raise exception 'Enter a valid phone number.' using errcode='22023';
  end if;
  requested_type := (order_payload->>'order_type')::public.order_type;
  requested_payment := (order_payload->>'payment_method')::public.payment_method;
  requested_payment_reference := nullif(btrim(order_payload->>'payment_reference'), '');
  if requested_payment_reference is not null and char_length(requested_payment_reference) > 80 then
    raise exception 'Payment reference is too long.' using errcode='22023';
  end if;
  requested_address := nullif(btrim(order_payload->>'delivery_address'), '');
  if requested_type='delivery' and (requested_address is null or char_length(requested_address) not between 5 and 400) then
    raise exception 'Enter a valid delivery address.' using errcode='22023';
  end if;
  if requested_type <> 'delivery' then requested_address := null; end if;
  if requested_type <> 'eat-in' and requested_payment <> 'momo' then
    raise exception 'Remote orders require MoMo.' using errcode='22023';
  end if;
  if jsonb_array_length(order_payload->'lines') not between 1 and 30 then
    raise exception 'An order must contain 1 to 30 item types.' using errcode='22023';
  end if;
  for item_record in select value from jsonb_array_elements(order_payload->'lines') loop
    if (item_record.value->>'quantity') !~ '^[0-9]+$' or (item_record.value->>'quantity')::integer not between 1 and 20 then
      raise exception 'Invalid item quantity.' using errcode='22023';
    end if;
    select m.price into current_item_price
    from public.menu_items m
    where m.id=item_record.value->>'item_id' and m.is_active and m.price>0
    for share;
    if not found then raise exception 'A menu item is no longer available. Refresh the menu and try again.' using errcode='22023'; end if;
    current_subtotal := current_subtotal + current_item_price * (item_record.value->>'quantity')::integer;
  end loop;
  if requested_type='delivery' then
    select numeric_value into delivery_fee_value from public.app_settings where setting_key='delivery_fee_zmw';
    delivery_fee_value := coalesce(delivery_fee_value,25);
  end if;
  select numeric_value into max_total from public.app_settings where setting_key='maximum_order_total_zmw';
  if current_subtotal+delivery_fee_value > coalesce(max_total,500) then
    raise exception 'The order exceeds the current order limit.' using errcode='22023';
  end if;
  insert into public.orders(customer_name,customer_phone,order_type,payment_method,payment_reference,delivery_address,subtotal,delivery_fee,total)
  values(requested_name,requested_phone,requested_type,requested_payment,requested_payment_reference,requested_address,current_subtotal,delivery_fee_value,current_subtotal+delivery_fee_value)
  returning orders.id,orders.order_number,orders.access_token into new_order_id,new_order_number,new_access_token;
  insert into public.order_lines(order_id,item_id,item_name,quantity,unit_price,line_total)
  select new_order_id,m.id,m.name,(line.value->>'quantity')::integer,m.price,m.price*(line.value->>'quantity')::integer
  from jsonb_array_elements(order_payload->'lines') line
  join public.menu_items m on m.id=line.value->>'item_id' and m.is_active and m.price>0;
  return query select new_order_id,'LLH-'||lpad(new_order_number::text,6,'0'),new_access_token;
end;
$$;

revoke all on function public.create_customer_order(jsonb) from public, anon;
grant execute on function public.create_customer_order(jsonb) to anon, authenticated;

create or replace function public.cancel_order(target_order_id uuid, reason text)
returns void
language plpgsql volatile security definer
set search_path=''
as $$
declare current_order public.orders%rowtype;
declare clean_reason text:=btrim(coalesce(reason,''));
begin
  perform public.require_staff();
  if char_length(clean_reason) not between 3 and 300 then
    raise exception 'Enter a cancellation reason of 3 to 300 characters.' using errcode='22023';
  end if;
  select * into current_order from public.orders where id=target_order_id for update;
  if not found then raise exception 'Order not found.' using errcode='P0002'; end if;
  if current_order.status in ('completed','cancelled') then
    raise exception 'This order can no longer be cancelled.' using errcode='23514';
  end if;
  update public.orders set status='cancelled',updated_at=now() where id=target_order_id;
  perform public.write_audit('order_cancelled','order',target_order_id::text,jsonb_build_object('from',current_order.status,'reason',clean_reason));
end;
$$;

revoke all on function public.cancel_order(uuid,text) from public, anon;
grant execute on function public.cancel_order(uuid,text) to authenticated;
