-- Add role column to staff_users (admin default, super_admin for owners)
alter table public.staff_users
  add column if not exists role text not null default 'admin'
  check (role in ('admin', 'super_admin'));

-- Backfill existing rows as admin where null (already defaulted)
update public.staff_users set role = 'admin' where role is null;

-- Update helper to expose role
create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.staff_users where user_id = auth.uid();
$$;

-- RLS: only super_admin can change roles
create policy "super_admin_update_staff_role"
  on public.staff_users
  for update
  using (public.current_staff_role() = 'super_admin')
  with check (public.current_staff_role() = 'super_admin');
