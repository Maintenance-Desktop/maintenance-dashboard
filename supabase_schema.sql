-- Maintena Cloud v3 — run once in Supabase SQL Editor on a NEW project.
-- Invitation-only company workspace. Do not expose the service_role key in frontend code.
create extension if not exists pgcrypto;
do $$ begin create type public.app_role as enum ('admin','supervisor','technician','operator'); exception when duplicate_object then null; end $$;
do $$ begin create type public.wo_status as enum ('open','in_progress','on_hold','completed','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type public.priority_level as enum ('low','medium','high','urgent'); exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default 'User', department text,
 role public.app_role not null default 'operator', created_at timestamptz not null default now()
);
create table if not exists public.assets (
 id uuid primary key default gen_random_uuid(), asset_code text unique not null, name text not null,
 category text, location text, department text, brand text, serial_number text,
 condition text not null default 'Baik', criticality text not null default 'Medium',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.work_orders (
 id uuid primary key default gen_random_uuid(), wo_number text unique not null,
 asset_id uuid references public.assets(id) on delete set null, asset_name_snapshot text,
 title text not null, description text, work_type text not null default 'Corrective',
 priority public.priority_level not null default 'medium', status public.wo_status not null default 'open',
 reporter_id uuid references public.profiles(id), reporter_name text, department text, location text,
 assignee_id uuid references public.profiles(id), target_date date, completed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.work_order_attachments (
 id uuid primary key default gen_random_uuid(), work_order_id uuid not null references public.work_orders(id) on delete cascade,
 storage_path text not null, file_name text, uploaded_by uuid references public.profiles(id), created_at timestamptz not null default now()
);
create table if not exists public.preventive_schedules (
 id uuid primary key default gen_random_uuid(), asset_id uuid references public.assets(id) on delete cascade,
 task text not null, frequency text not null, due_date date not null, assigned_to uuid references public.profiles(id),
 status text not null default 'Terjadwal', created_at timestamptz not null default now()
);
create table if not exists public.breakdown_reports (
 id uuid primary key default gen_random_uuid(), report_number text unique not null,
 asset_id uuid references public.assets(id), work_order_id uuid references public.work_orders(id),
 symptom text not null, operational_impact text, reported_by uuid references public.profiles(id),
 status text not null default 'Baru', created_at timestamptz not null default now()
);
create index if not exists work_orders_created_idx on public.work_orders(created_at desc);
create index if not exists work_orders_assignee_idx on public.work_orders(assignee_id);
create index if not exists pm_due_date_idx on public.preventive_schedules(due_date);

-- Profile is auto-created for each invited/authenticated user. Role is always operator by default;
-- never trust user-editable auth metadata to assign privileged roles.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 insert into public.profiles(id,full_name,department,role)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',split_part(new.email,'@',1)),new.raw_user_meta_data->>'department','operator')
 on conflict(id) do nothing;
 return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.current_app_role() returns public.app_role
language sql stable security definer set search_path=public as $$
 select role from public.profiles where id=auth.uid();
$$;
create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path=public as $$
 select coalesce(public.current_app_role() in ('admin','supervisor'),false);
$$;

alter table public.profiles enable row level security;
alter table public.assets enable row level security;
alter table public.work_orders enable row level security;
alter table public.work_order_attachments enable row level security;
alter table public.preventive_schedules enable row level security;
alter table public.breakdown_reports enable row level security;

-- Re-runnable policy setup.
do $$ declare p record; begin
 for p in select schemaname,tablename,policyname from pg_policies where schemaname='public' and tablename in ('profiles','assets','work_orders','work_order_attachments','preventive_schedules','breakdown_reports') loop
  execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename);
 end loop;
end $$;

-- Company users can see the directory; only admin can change roles/profile data.
create policy profiles_read_company on public.profiles for select to authenticated using (true);
create policy profiles_update_self on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid() and role=public.current_app_role());
create policy profiles_admin_update on public.profiles for update to authenticated using (public.current_app_role()='admin') with check (public.current_app_role()='admin');

create policy assets_read_company on public.assets for select to authenticated using (true);
create policy assets_manager_insert on public.assets for insert to authenticated with check (public.is_manager());
create policy assets_manager_update on public.assets for update to authenticated using (public.is_manager()) with check (public.is_manager());
create policy assets_admin_delete on public.assets for delete to authenticated using (public.current_app_role()='admin');

create policy wo_read_company on public.work_orders for select to authenticated using (true);
create policy wo_insert_company on public.work_orders for insert to authenticated with check (reporter_id=auth.uid());
create policy wo_manager_update on public.work_orders for update to authenticated using (public.is_manager()) with check (public.is_manager());
create policy wo_technician_update_assigned on public.work_orders for update to authenticated using (assignee_id=auth.uid() and public.current_app_role()='technician') with check (assignee_id=auth.uid() and public.current_app_role()='technician');
create policy wo_admin_delete on public.work_orders for delete to authenticated using (public.current_app_role()='admin');

create policy attachment_read_company on public.work_order_attachments for select to authenticated using (true);
create policy attachment_insert_user on public.work_order_attachments for insert to authenticated with check (uploaded_by=auth.uid());
create policy attachment_manager_delete on public.work_order_attachments for delete to authenticated using (public.is_manager());

create policy pm_read_company on public.preventive_schedules for select to authenticated using (true);
create policy pm_manager_all on public.preventive_schedules for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy breakdown_read_company on public.breakdown_reports for select to authenticated using (true);
create policy breakdown_insert_user on public.breakdown_reports for insert to authenticated with check (reported_by=auth.uid());
create policy breakdown_manager_update on public.breakdown_reports for update to authenticated using (public.is_manager()) with check (public.is_manager());

-- Private bucket for work order evidence. Authenticated users only; bucket is not public.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('maintena-wo','maintena-wo',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do nothing;
drop policy if exists maintena_storage_read on storage.objects;
drop policy if exists maintena_storage_insert on storage.objects;
drop policy if exists maintena_storage_delete on storage.objects;
create policy maintena_storage_read on storage.objects for select to authenticated using (bucket_id='maintena-wo');
create policy maintena_storage_insert on storage.objects for insert to authenticated with check (bucket_id='maintena-wo');
create policy maintena_storage_delete on storage.objects for delete to authenticated using (bucket_id='maintena-wo' and public.is_manager());

-- IMPORTANT: after inviting the first employee, promote that account to admin manually:
-- update public.profiles set role='admin' where id=(select id from auth.users where email='admin@company.co.id');
