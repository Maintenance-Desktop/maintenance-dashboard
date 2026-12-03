-- Maintena extension: preventive schedule management + spare-part inventory.
-- Run once in Supabase SQL Editor AFTER the original Maintena schema.
create table if not exists public.spare_parts (
 id uuid primary key default gen_random_uuid(), part_code text not null unique, name text not null,
 category text, unit text not null default 'pcs', location text,
 current_stock integer not null default 0 check (current_stock >= 0),
 min_stock integer not null default 0 check (min_stock >= 0), unit_cost numeric(14,2),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.spare_part_transactions (
 id uuid primary key default gen_random_uuid(), spare_part_id uuid not null references public.spare_parts(id) on delete restrict,
 movement_type text not null check (movement_type in ('in','out','adjustment')),
 quantity integer not null check (quantity > 0), reference text, notes text,
 created_by uuid references public.profiles(id), created_by_name text, created_at timestamptz not null default now()
);
alter table public.preventive_schedules add column if not exists assigned_name text;
alter table public.spare_parts enable row level security;
alter table public.spare_part_transactions enable row level security;
drop policy if exists spare_parts_read_company on public.spare_parts;
drop policy if exists spare_parts_manager_insert on public.spare_parts;
drop policy if exists spare_parts_manager_update on public.spare_parts;
drop policy if exists spare_parts_admin_delete on public.spare_parts;
drop policy if exists spare_tx_read_company on public.spare_part_transactions;
drop policy if exists spare_tx_insert_company on public.spare_part_transactions;
create policy spare_parts_read_company on public.spare_parts for select to authenticated using (true);
create policy spare_parts_manager_insert on public.spare_parts for insert to authenticated with check (public.is_manager());
create policy spare_parts_manager_update on public.spare_parts for update to authenticated using (public.is_manager()) with check (public.is_manager());
create policy spare_parts_admin_delete on public.spare_parts for delete to authenticated using (public.current_app_role()='admin');
create policy spare_tx_read_company on public.spare_part_transactions for select to authenticated using (true);
create policy spare_tx_insert_company on public.spare_part_transactions for insert to authenticated with check (created_by=auth.uid());
create or replace function public.record_spare_part_movement(p_spare_part_id uuid,p_movement_type text,p_quantity integer,p_reference text default null,p_notes text default null)
returns void language plpgsql security definer set search_path=public as $$
declare v_stock integer; v_name text;
begin
 if auth.uid() is null then raise exception 'Login diperlukan'; end if;
 if public.current_app_role() not in ('admin','supervisor','technician') then raise exception 'Role tidak diizinkan mencatat transaksi stok'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Jumlah harus lebih dari nol'; end if;
 if p_movement_type not in ('in','out','adjustment') then raise exception 'Jenis transaksi tidak valid'; end if;
 select current_stock into v_stock from public.spare_parts where id=p_spare_part_id for update;
 if not found then raise exception 'Spare part tidak ditemukan'; end if;
 if p_movement_type='out' and v_stock<p_quantity then raise exception 'Stok tidak mencukupi'; end if;
 update public.spare_parts set current_stock=case when p_movement_type='in' then current_stock+p_quantity when p_movement_type='out' then current_stock-p_quantity else p_quantity end,updated_at=now() where id=p_spare_part_id;
 select full_name into v_name from public.profiles where id=auth.uid();
 insert into public.spare_part_transactions(spare_part_id,movement_type,quantity,reference,notes,created_by,created_by_name)
 values(p_spare_part_id,p_movement_type,p_quantity,p_reference,p_notes,auth.uid(),v_name);
end; $$;

grant execute on function public.record_spare_part_movement(uuid,text,integer,text,text) to authenticated;
