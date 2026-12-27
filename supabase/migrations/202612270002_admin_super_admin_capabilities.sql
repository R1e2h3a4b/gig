-- Role-capable administration, audit trail, reports, and secure operational RPCs.

alter table public.staff_users
  add column if not exists role text,
  add column if not exists blocked boolean not null default false,
  add column if not exists blocked_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists display_name text not null default '',
  add column if not exists updated_at timestamptz not null default now();

drop policy if exists "super_admin_update_staff_role" on public.staff_users;

create table if not exists public.menu_categories (
  id text primary key,
  name text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.menu_categories (id,name,sort_order) values
  ('mains','Mains',10),('sides','Sides',20),('drinks','Drinks',30)
on conflict (id) do nothing;

create table if not exists public.restaurant_profile (
  id boolean primary key default true check (id),
  name text not null default 'Restaurant',
  momo_number text not null default '',
  opening_hours text not null default '',
  paid_until timestamptz,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.restaurant_profile (id,name) values (true,'Restaurant') on conflict (id) do nothing;

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_created_idx on public.audit_log(created_at desc);

alter table public.menu_categories enable row level security;
alter table public.restaurant_profile enable row level security;
alter table public.audit_log enable row level security;

create policy "Anyone can read active categories" on public.menu_categories for select to anon,authenticated using (is_active);
create policy "Anyone can read restaurant profile" on public.restaurant_profile for select to anon,authenticated using (true);
create policy "Staff can read audit log" on public.audit_log for select to authenticated using (exists(select 1 from public.staff_users s where s.user_id=auth.uid() and s.blocked=false));

drop policy if exists "Only staff can read own staff membership" on public.staff_users;
create policy "Staff can read own membership" on public.staff_users for select to authenticated using (user_id=auth.uid());

grant select on public.menu_categories, public.restaurant_profile to anon,authenticated;
grant select on public.audit_log to authenticated;
revoke insert,update,delete on public.menu_items,public.menu_categories,public.restaurant_profile,public.orders,public.order_lines,public.staff_users,public.audit_log from anon,authenticated;

create or replace function public.current_staff_role()
returns text language sql stable security definer set search_path='' as $$
  select s.role from public.staff_users s where s.user_id=auth.uid() and s.blocked=false and s.deleted_at is null;
$$;

create or replace function public.is_restaurant_staff()
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.staff_users s where s.user_id=auth.uid() and s.blocked=false and s.deleted_at is null);
$$;

create or replace function public.require_super_admin()
returns void language plpgsql security definer set search_path='' as $$
begin
  if coalesce(public.current_staff_role(),'') <> 'super_admin' then
    raise exception 'Super Admin access required.' using errcode='42501';
  end if;
end; $$;

create or replace function public.require_staff()
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.is_restaurant_staff() then raise exception 'Active staff access required.' using errcode='42501'; end if;
end; $$;

create or replace function public.write_audit(action_name text, entity_type text, entity_id text default null, metadata jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare audit_id bigint;
begin
  perform public.require_staff();
  insert into public.audit_log(actor_user_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),action_name,entity_type,entity_id,coalesce(metadata,'{}'::jsonb)) returning id into audit_id;
  return audit_id;
end; $$;

create or replace function public.upsert_menu_item(payload jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare
  role_name text:=public.current_staff_role();
  item_id text:=nullif(btrim(payload->>'id'),'');
  old_price integer;
  new_price integer;
begin
  perform public.require_staff();
  new_price:=(payload->>'price')::integer;
  if new_price is null or new_price<=0 then raise exception 'A positive price is required.' using errcode='22023'; end if;
  if item_id is not null then
    select price into old_price from public.menu_items where id=item_id;
    if not found then raise exception 'Product not found.' using errcode='P0002'; end if;
  end if;
  if role_name='super_admin' then
    if item_id is null then raise exception 'Super Admin cannot set a new product price. Ask an Admin to create the product.' using errcode='42501'; end if;
    if old_price<>new_price then raise exception 'Super Admin is view-only for product prices.' using errcode='42501'; end if;
  end if;
  if item_id is null then item_id:=coalesce(nullif(btrim(payload->>'id'),''),lower(regexp_replace(gen_random_uuid()::text,'-','','g'))); end if;
  insert into public.menu_items(id,name,category,price,description,note,availability,image,is_active,sort_order)
  values(item_id,btrim(payload->>'name'),btrim(payload->>'category'),new_price,coalesce(payload->>'description',''),coalesce(payload->>'note',''),coalesce(payload->>'availability','Available'),coalesce(payload->>'image',''),coalesce((payload->>'is_active')::boolean,true),coalesce((payload->>'sort_order')::integer,0))
  on conflict(id) do update set name=excluded.name,category=excluded.category,price=excluded.price,description=excluded.description,note=excluded.note,availability=excluded.availability,image=excluded.image,is_active=excluded.is_active,sort_order=excluded.sort_order,updated_at=now();
  perform public.write_audit(case when old_price is null then 'product_created' else 'product_updated' end,'menu_item',item_id,jsonb_build_object('category',payload->>'category','availability',payload->>'availability'));
  return item_id;
end; $$;

create or replace function public.delete_menu_item(target_id text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.require_staff();
  update public.menu_items set is_active=false,updated_at=now() where id=target_id;
  if not found then raise exception 'Product not found.' using errcode='P0002'; end if;
  perform public.write_audit('product_deleted','menu_item',target_id,'{}'::jsonb);
end; $$;

create or replace function public.set_menu_item_availability(target_id text, available boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.require_staff();
  update public.menu_items set is_active=available,availability=case when available then coalesce(availability,'Available') else 'Available' end,updated_at=now() where id=target_id;
  if not found then raise exception 'Product not found.' using errcode='P0002'; end if;
  perform public.write_audit('product_availability_changed','menu_item',target_id,jsonb_build_object('is_active',available));
end; $$;

create or replace function public.upsert_menu_category(payload jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare cat_id text:=coalesce(nullif(btrim(payload->>'id'),''),lower(regexp_replace(gen_random_uuid()::text,'-','','g'))); begin
  perform public.require_super_admin();
  insert into public.menu_categories(id,name,sort_order,is_active) values(cat_id,btrim(payload->>'name'),coalesce((payload->>'sort_order')::integer,0),coalesce((payload->>'is_active')::boolean,true))
  on conflict(id) do update set name=excluded.name,sort_order=excluded.sort_order,is_active=excluded.is_active,updated_at=now();
  perform public.write_audit('category_updated','category',cat_id,payload);
  return cat_id;
end; $$;

create or replace function public.update_restaurant_profile(payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.require_super_admin();
  update public.restaurant_profile set
    name=coalesce(nullif(btrim(payload->>'name'),''),name),momo_number=coalesce(payload->>'momo_number',momo_number),opening_hours=coalesce(payload->>'opening_hours',opening_hours),paid_until=(payload->>'paid_until')::timestamptz,is_active=coalesce((payload->>'is_active')::boolean,is_active),updated_at=now() where id=true;
  perform public.write_audit('restaurant_profile_updated','restaurant_profile','1',payload-'paid_until');
end; $$;

create or replace function public.hard_delete_order(target_order_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare line_count integer; begin
  perform public.require_super_admin();
  select count(*) into line_count from public.order_lines where order_id=target_order_id;
  delete from public.orders where id=target_order_id;
  if not found then raise exception 'Order not found.' using errcode='P0002'; end if;
  perform public.write_audit('order_hard_deleted','order',target_order_id::text,jsonb_build_object('order_lines_removed',line_count));
end; $$;

create or replace function public.delete_completed_orders_before(cutoff timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare deleted_count integer:=0; begin
  perform public.require_super_admin();
  delete from public.orders where status='completed' and created_at<cutoff;
  get diagnostics deleted_count=row_count;
  perform public.write_audit('completed_orders_deleted','order',null,jsonb_build_object('cutoff',cutoff,'deleted_count',deleted_count));
  return deleted_count;
end; $$;

create or replace function public.list_audit_log(limit_count integer default 200)
returns setof public.audit_log language sql stable security definer set search_path='' as $$
  select * from public.audit_log a
  where public.is_restaurant_staff()
  order by created_at desc limit greatest(1,least(coalesce(limit_count,200),1000));
$$;

create or replace function public.get_admin_reports(range_name text default 'today')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; begin
  perform public.require_staff();
  if range_name='today' then
    select jsonb_build_object(
      'range','today','orders',count(*),'revenue',coalesce(sum(total) filter(where status='completed'),0),
      'pending',count(*) filter(where status='pending'),'completed',count(*) filter(where status='completed'),'cancelled',count(*) filter(where status='cancelled'))
    into result from public.orders where created_at>=date_trunc('day',now());
  else
    select jsonb_build_object(
      'range','history','orders',count(*),'revenue',coalesce(sum(total) filter(where status='completed'),0),
      'by_status',(select coalesce(jsonb_object_agg(status,status_count),'{}'::jsonb) from (select status,count(*) as status_count from public.orders group by status) s)
    ) into result from public.orders;
  end if;
  return result;
end; $$;

create or replace function public.export_all_data()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_super_admin();
  return jsonb_build_object(
    'orders',(select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc),'[]'::jsonb) from public.orders o),
    'order_lines',(select coalesce(jsonb_agg(to_jsonb(l)),'[]'::jsonb) from public.order_lines l),
    'menu_items',(select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) from public.menu_items m),
    'categories',(select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) from public.menu_categories c),
    'audit_log',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from public.audit_log a));
end; $$;

create or replace function public.change_staff_role(target_user_id uuid, next_role text)
returns void language plpgsql security definer set search_path='' as $$
declare super_count integer; begin
  perform public.require_super_admin();
  if next_role not in ('admin','super_admin') then raise exception 'Invalid role.' using errcode='22023'; end if;
  select count(*) into super_count from public.staff_users where role='super_admin' and blocked=false and deleted_at is null;
  if auth.uid()=target_user_id then raise exception 'You cannot change your own role.' using errcode='42501'; end if;
  if super_count<=1 and exists(select 1 from public.staff_users where user_id=target_user_id and role='super_admin') and next_role='admin' then raise exception 'At least one Super Admin must remain active.' using errcode='23514'; end if;
  update public.staff_users set role=next_role,updated_at=now() where user_id=target_user_id and deleted_at is null;
  if not found then raise exception 'Staff account not found.' using errcode='P0002'; end if;
  perform public.write_audit('staff_role_changed','staff_account',target_user_id::text,jsonb_build_object('role',next_role));
end; $$;

create or replace function public.set_staff_blocked(target_user_id uuid, blocked boolean)
returns void language plpgsql security definer set search_path='' as $$
declare super_count integer; next_blocked boolean:=blocked; begin
  perform public.require_super_admin();
  if auth.uid()=target_user_id then raise exception 'You cannot block or unblock your own account.' using errcode='42501'; end if;
  select count(*) into super_count from public.staff_users where role='super_admin' and blocked=false and deleted_at is null;
  if next_blocked and super_count<=1 and exists(select 1 from public.staff_users where user_id=target_user_id and role='super_admin') then raise exception 'At least one Super Admin must remain active.' using errcode='23514'; end if;
  update public.staff_users set blocked=next_blocked,blocked_at=case when next_blocked then now() else null end,updated_at=now() where user_id=target_user_id and deleted_at is null;
  if not found then raise exception 'Staff account not found.' using errcode='P0002'; end if;
  perform public.write_audit(case when next_blocked then 'staff_blocked' else 'staff_unblocked' end,'staff_account',target_user_id::text,'{}'::jsonb);
end; $$;

create or replace function public.create_staff_membership(target_user_id uuid, display_name text, next_role text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.require_super_admin();
  if next_role not in ('admin','super_admin') then raise exception 'Invalid role.' using errcode='22023'; end if;
  insert into public.staff_users(user_id,display_name,role,blocked) values(target_user_id,btrim(display_name),next_role,false)
  on conflict(user_id) do update set display_name=excluded.display_name,role=excluded.role,blocked=false,deleted_at=null,updated_at=now();
  perform public.write_audit('staff_created','staff_account',target_user_id::text,jsonb_build_object('role',next_role));
end; $$;

revoke all on function public.require_super_admin() from public,anon,authenticated;
revoke all on function public.require_staff() from public,anon,authenticated;
revoke all on function public.upsert_menu_item(jsonb),public.delete_menu_item(text),public.set_menu_item_availability(text,boolean),public.upsert_menu_category(jsonb),public.update_restaurant_profile(jsonb),public.hard_delete_order(uuid),public.delete_completed_orders_before(timestamptz),public.get_admin_reports(text),public.list_audit_log(integer),public.export_all_data(),public.change_staff_role(uuid,text),public.set_staff_blocked(uuid,boolean),public.create_staff_membership(uuid,text,text),public.write_audit(text,text,text,jsonb) from public,anon;
grant execute on function public.upsert_menu_item(jsonb),public.delete_menu_item(text),public.set_menu_item_availability(text,boolean),public.upsert_menu_category(jsonb),public.update_restaurant_profile(jsonb),public.hard_delete_order(uuid),public.delete_completed_orders_before(timestamptz),public.get_admin_reports(text),public.list_audit_log(integer),public.export_all_data(),public.change_staff_role(uuid,text),public.set_staff_blocked(uuid,boolean),public.create_staff_membership(uuid,text,text),public.write_audit(text,text,text,jsonb) to authenticated;
