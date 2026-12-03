# Maintena Cloud v4 — Modern Green UI

Redesign UI modern dengan tema green, responsive desktop dan mobile. Integrasi Supabase Auth/PostgreSQL/RLS serta modul operasional dipertahankan.

Website maintenance perusahaan berbasis Supabase. Frontend static, responsif untuk desktop/HP, dan dapat di-host pada free tier Vercel.

## Tampilan v4
- Sidebar hijau modern dengan navigasi workspace.
- Dashboard ringkasan Work Order, distribusi status, jadwal PM terdekat, dan peringatan low stock.
- Layout responsive desktop/tablet/mobile dengan menu drawer pada layar kecil.
- Form login, dialog input, tabel, badge status, dan kartu KPI diperbarui.

## Modul
- Login karyawan melalui undangan Supabase Auth (company-only).
- Dashboard ringkasan aset dan Work Order.
- Asset Register dan Work Order.
- Preventive Maintenance: membuat dan melihat jadwal per aset, frekuensi, due date, PIC.
- Spare Part Inventory: master part, stok saat ini, minimum stock, indikator restock.
- Transaksi spare part: barang masuk, barang keluar, penyesuaian stok, referensi WO, catatan, dan riwayat transaksi. Pengurangan stok divalidasi di database agar tidak minus.
- Role: admin, supervisor, technician, operator.

## Status konfigurasi
- `config.js` sudah berisi Supabase Project URL dan Publishable Key yang diberikan pemilik project.
- `supabase_schema.sql` adalah schema inti Maintena yang sebelumnya sudah dijalankan.
- `MAINTENA_SPAREPARTS_PM_MIGRATION.sql` menambahkan tabel spare part, log transaksi, dan kolom PIC pada jadwal PM. **Jalankan file migrasi ini satu kali di Supabase SQL Editor sebelum memakai modul Spare Parts dan fitur PIC PM.**

## Deploy gratis ke Vercel
1. Buat repository GitHub baru, misalnya `maintena-cloud`.
2. Upload semua isi folder ini ke root repository.
3. Login ke https://vercel.com, pilih Add New > Project, lalu import repository.
4. Framework Preset: Other. Build Command: kosongkan. Output Directory: `.`. Install Command: kosongkan.
5. Klik Deploy. URL website akan diberikan oleh Vercel.
6. Di Supabase > Authentication > URL Configuration, masukkan URL Vercel ke Site URL dan Redirect URLs.

## Login company-only
1. Supabase > Authentication > Providers > Email: aktifkan Email.
2. Matikan public sign-ups / Allow new users to sign up.
3. Authentication > Users > Invite user untuk mengundang admin dan karyawan.
4. Login pertama akan membuat profile role `operator`.
5. Promosikan admin pertama melalui SQL Editor (ganti email):
   ```sql
   update public.profiles set role='admin'
   where id=(select id from auth.users where email='admin@company.co.id');
   ```
6. Role supervisor/technician dapat ditetapkan melalui SQL Editor. Jangan berikan akses Supabase Dashboard kepada karyawan.

## Hak akses
- Admin/supervisor: kelola aset, jadwal PM, master spare part.
- Admin/supervisor/technician: catat transaksi stok.
- Operator: login, melihat data perusahaan, membuat Work Order.

## Keamanan
- `config.js` hanya berisi Project URL dan publishable key, bukan secret key.
- Jangan pernah memasukkan `service_role` key ke frontend.
- Pertahankan Row Level Security (RLS) aktif.
- Gunakan invite-only access untuk akun perusahaan.

## Catatan pemakaian
- Frekuensi PM dicatat sebagai jadwal; sistem belum membuat jadwal berulang otomatis atau mengirim notifikasi email/WhatsApp.
- Untuk penyesuaian stok, isi jumlah sebagai **stok akhir** yang benar, bukan selisih.
- Fitur upload foto WO, edit/hapus master data, approval PM, dan laporan ekspor lanjutan dapat ditambahkan pada iterasi berikutnya.
