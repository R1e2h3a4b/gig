create extension if not exists pgcrypto;

create type public.order_type as enum ('eat-in', 'pickup', 'delivery');
create type public.payment_method as enum ('momo', 'venue-cash');
create type public.order_status as enum ('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled');

create table public.menu_items (
  id text primary key,
  name text not null,
  category text not null check (category in ('Mains', 'Sides', 'Drinks')),
  price integer not null check (price > 0),
  description text not null default '',
  note text not null default '',
  availability text not null default 'Available' check (availability in ('Available', 'Popular')),
  image text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.app_settings (
  setting_key text primary key,
  numeric_value integer not null check (numeric_value >= 0),
  updated_at timestamptz not null default now()
);

create table public.staff_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  customer_phone text not null check (char_length(customer_phone) between 8 and 24),
  order_type public.order_type not null,
  payment_method public.payment_method not null,
  payment_reference text,
  payment_verified boolean not null default false,
  delivery_address text,
  subtotal integer not null check (subtotal > 0),
  delivery_fee integer not null default 0 check (delivery_fee >= 0),
  total integer not null check (total = subtotal + delivery_fee),
  status public.order_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((order_type = 'delivery' and delivery_address is not null and char_length(delivery_address) between 5 and 400) or (order_type <> 'delivery' and delivery_address is null)),
  check (order_type = 'eat-in' or payment_method = 'momo')
);

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  item_id text not null,
  item_name text not null,
  quantity integer not null check (quantity between 1 and 20),
  unit_price integer not null check (unit_price > 0),
  line_total integer not null check (line_total = quantity * unit_price),
  unique (order_id, item_id)
);

create index orders_created_at_idx on public.orders (created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index order_lines_order_id_idx on public.order_lines (order_id);

alter table public.menu_items enable row level security;
alter table public.app_settings enable row level security;
alter table public.staff_users enable row level security;
alter table public.orders enable row level security;
alter table public.order_lines enable row level security;

create policy "Anyone can read active menu items" on public.menu_items for select to anon, authenticated using (is_active);
create policy "Only staff can read own staff membership" on public.staff_users for select to authenticated using (user_id = (select auth.uid()));
create policy "Staff can read orders" on public.orders for select to authenticated using (exists (select 1 from public.staff_users s where s.user_id = (select auth.uid())));
create policy "Staff can read order lines" on public.order_lines for select to authenticated using (exists (select 1 from public.staff_users s where s.user_id = (select auth.uid())));

grant select on public.menu_items to anon, authenticated;
grant select on public.staff_users, public.orders, public.order_lines to authenticated;
grant usage on schema public to anon, authenticated;
insert into public.app_settings (setting_key, numeric_value) values ('delivery_fee_zmw', 25), ('maximum_order_total_zmw', 500) on conflict (setting_key) do nothing;
insert into public.menu_items (id, name, category, price, description, note, availability, image, sort_order) values
  ('nshima-chicken', 'Nshima & grilled chicken', 'Mains', 85, 'Grilled chicken served with a generous portion of nshima.', 'Made for a proper lunch', 'Popular', 'https://images.unsplash.com/photo-1532634896-26909d0d4b8c?auto=format&fit=crop&w=1000&q=85', 10),
  ('beef-stew-rice', 'Beef stew with rice', 'Mains', 95, 'Slow-simmered beef stew paired with fluffy rice.', 'Comfort in every spoonful', 'Available', 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=1000&q=85', 20),
  ('chibwabwa-nshima', 'Chibwabwa with nshima', 'Sides', 35, 'A much-loved pumpkin-leaf side, served with nshima.', 'A taste of home', 'Available', 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1000&q=85', 30),
  ('maheu-original', 'Maheu, original', 'Drinks', 15, 'A cool, classic sip to go with your meal.', 'Chilled and refreshing', 'Available', 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=1000&q=85', 40)
on conflict (id) do nothing;

create or replace function public.is_restaurant_staff()
returns boolean
language sql stable security definer
set search_path = ''
as $$ select exists (select 1 from public.staff_users where user_id = auth.uid()); $$;

create or replace function public.create_customer_order(order_payload jsonb)
returns table(id uuid, order_number text)
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  new_order_id uuid;
  new_order_number bigint;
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
  if jsonb_typeof(order_payload) <> 'object' or jsonb_typeof(order_payload->'lines') <> 'array' then
    raise exception 'Invalid order details.' using errcode = '22023';
  end if;
  requested_name := btrim(order_payload->>'customer_name');
  requested_phone := btrim(order_payload->>'customer_phone');
  if requested_name is null or char_length(requested_name) not between 1 and 120 then raise exception 'Enter a valid customer name.' using errcode = '22023'; end if;
  if requested_phone is null or requested_phone !~ '^\+?[0-9 ()-]{8,24}$' then raise exception 'Enter a valid phone number.' using errcode = '22023'; end if;
  requested_type := (order_payload->>'order_type')::public.order_type;
  requested_payment := (order_payload->>'payment_method')::public.payment_method;
  requested_payment_reference := nullif(btrim(order_payload->>'payment_reference'), '');
  if requested_payment_reference is not null and char_length(requested_payment_reference) > 80 then raise exception 'Payment reference is too long.' using errcode = '22023'; end if;
  requested_address := nullif(btrim(order_payload->>'delivery_address'), '');
  if requested_type = 'delivery' and (requested_address is null or char_length(requested_address) not between 5 and 400) then raise exception 'Enter a valid delivery address.' using errcode = '22023'; end if;
  if requested_type <> 'delivery' then requested_address := null; end if;
  if requested_type <> 'eat-in' and requested_payment <> 'momo' then raise exception 'Remote orders require MoMo.' using errcode = '22023'; end if;
  if jsonb_array_length(order_payload->'lines') not between 1 and 30 then raise exception 'An order must contain 1 to 30 item types.' using errcode = '22023'; end if;
  for item_record in select value from jsonb_array_elements(order_payload->'lines') loop
    if (item_record.value->>'quantity') !~ '^[0-9]+$' or (item_record.value->>'quantity')::integer not between 1 and 20 then raise exception 'Invalid item quantity.' using errcode = '22023'; end if;
    select m.price into current_item_price from public.menu_items m where m.id = item_record.value->>'item_id' and m.is_active for share;
    if not found then raise exception 'A menu item is no longer available. Refresh the menu and try again.' using errcode = '22023'; end if;
    current_subtotal := current_subtotal + current_item_price * (item_record.value->>'quantity')::integer;
  end loop;
  if requested_type = 'delivery' then select numeric_value into delivery_fee_value from public.app_settings where setting_key = 'delivery_fee_zmw'; delivery_fee_value := coalesce(delivery_fee_value, 25); end if;
  select numeric_value into max_total from public.app_settings where setting_key = 'maximum_order_total_zmw';
  if current_subtotal + delivery_fee_value > coalesce(max_total, 500) then raise exception 'The order exceeds the current order limit.' using errcode = '22023'; end if;
  insert into public.orders (customer_name, customer_phone, order_type, payment_method, payment_reference, delivery_address, subtotal, delivery_fee, total)
  values (requested_name, requested_phone, requested_type, requested_payment, requested_payment_reference, requested_address, current_subtotal, delivery_fee_value, current_subtotal + delivery_fee_value)
  returning orders.id, orders.order_number into new_order_id, new_order_number;
  insert into public.order_lines (order_id, item_id, item_name, quantity, unit_price, line_total)
  select new_order_id, m.id, m.name, (line.value->>'quantity')::integer, m.price, m.price * (line.value->>'quantity')::integer
  from jsonb_array_elements(order_payload->'lines') line
  join public.menu_items m on m.id = line.value->>'item_id' and m.is_active;
  return query select new_order_id, 'LLH-' || lpad(new_order_number::text, 6, '0');
end;
$$;

create or replace function public.update_order_status(target_order_id uuid, next_status public.order_status)
returns void
language plpgsql volatile security definer
set search_path = public, pg_temp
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

create or replace function public.set_order_payment_verification(target_order_id uuid, is_verified boolean)
returns void
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if not public.is_restaurant_staff() then raise exception 'Staff access required.' using errcode = '42501'; end if;
  if not is_verified and exists (select 1 from public.orders where id = target_order_id and status in ('preparing', 'ready', 'completed')) then raise exception 'Payment verification cannot be reversed after preparation starts.' using errcode = '23514'; end if;
  update public.orders set payment_verified = is_verified, updated_at = now() where id = target_order_id;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function public.create_customer_order(jsonb) from public;
revoke all on function public.update_order_status(uuid, public.order_status) from public;
revoke all on function public.set_order_payment_verification(uuid, boolean) from public;
revoke all on function public.is_restaurant_staff() from public;
grant execute on function public.create_customer_order(jsonb) to anon, authenticated;
grant execute on function public.update_order_status(uuid, public.order_status) to authenticated;
grant execute on function public.set_order_payment_verification(uuid, boolean) to authenticated;
grant execute on function public.is_restaurant_staff() to authenticated;
