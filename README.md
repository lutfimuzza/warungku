# WarungKu — Aplikasi Toko & POS Offline-First

Aplikasi web full-stack ringan dan responsif (Laptop, Tablet, HP) untuk **Toko / Warung Kecil**, dirancang dengan arsitektur **Single-Server Unified** (1 Repo Git, 1 Domain tanpa subdomain API) agar siap di-deploy langsung ke **Hostinger (Node.js + MySQL)**.

Repository: `https://github.com/lutfimuzza/warungku.git`

---

## Fitur Utama

1. **Frontstore / Belanja Online (`/`)**
   - Dapat diaktifkan/nonaktifkan dari Admin Panel (`frontstore_enabled`).
   - Jika aktif: menampilkan katalog produk, filter kategori, pencarian instan, keranjang slide-over, checkout (Ambil di Warung / Antar Lokal, Tunai/COD, Transfer Bank, QRIS), dan tombol konfirmasi ke WhatsApp warung.
   - Jika nonaktif: `/` langsung menampilkan Login Panel dan endpoint publik `POST /api/orders` mengembalikan HTTP `403`.

2. **POS / Kasir Offline-First (`/pos`)**
   - Split-screen responsif di desktop/tablet, tab katalog/keranjang di HP.
   - Pencarian cepat + dukungan barcode scanner USB (Enter) & kamera HP.
   - **Offline-First (PWA + Dexie/IndexedDB)**: transaksi tetap berjalan & struk tetap bisa dicetak saat internet mati; otomatis tersinkronisasi ke MySQL saat online kembali (idempotent menggunakan `client_uuid`).
   - Metode bayar lengkap: Tunai (nominal cepat + kembalian), Non-Tunai (Bank / Non-Bank), dan Kasbon/Hutang.
   - Cetak Struk Thermal (`58mm`/`80mm`) + kirim struk via WhatsApp.
   - Fitur Buka & Tutup Shift Kasir (hitung selisih uang fisik vs sistem).

3. **Admin Panel (`/admin`)**
   - **Dashboard**: Omset hari ini, laba bersih hari ini, pesanan online menunggu, peringatan stok menipis & produk mendekati kedaluwarsa.
   - **Pesanan Online**: Kelola status pesanan dari Frontstore (`Pending -> Diproses -> Selesai/Batal`).
   - **Inventori & Stock Opname**: CRUD produk + upload foto ke `storage/uploads/`, penyesuaian stok (kulakan, opname fisik, rusak, expired).
   - **Keuangan, Akun Pembayaran & Kasbon**: Kelola akun kas/bank/QRIS, catat kas masuk/keluar manual, dan terima pembayaran/cicilan kasbon.
   - **Laporan Komplit (Filter Tanggal, Export CSV, Print)**: Omset & Laba Rugi, Mutasi Stok & Fast/Slow Moving, Kalkulasi Aset Warung, dan Riwayat Shift Kasir.
   - **Pengaturan Toko & Pengguna**: Toggle Frontstore, toggle Buka/Tutup warung, info warung, dan manajemen akun Admin/Kasir.

---

## Akun Default (Seeder Otomatis)

Saat server pertama kali dijalankan pada database kosong, seeder otomatis membuat:
- **Admin**: username `admin` | password `admin123`
- **Kasir**: username `kasir` | password `kasir123`

> **Penting:** Segera ubah password atau buat akun baru setelah login di production.

---

## Setup Lokal (Development)

### 1. Persiapan Database MySQL
Buat database kosong di MySQL lokal Anda (misal via phpMyAdmin, MySQL Workbench, atau CLI):
```sql
CREATE DATABASE dbwarungku CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
*(Tabel di `server/schema.sql` dan data seeder awal akan dibuat otomatis saat server dijalankan pertama kali, atau Anda bisa mengimpor `server/schema.sql` secara manual.)*

### 2. Konfigurasi `.env`
Salin `.env.example` menjadi `.env` di root folder:
```bash
cp .env.example .env
```
Sesuaikan isi `.env`:
```env
PORT=3000
NODE_ENV=development
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=dbwarungku
JWT_SECRET=rahasia_jwt_yang_panjang_dan_aman
```

### 3. Instalasi Dependensi & Jalankan
```bash
npm run install:all
```
Jalankan backend & frontend secara bersamaan di 2 terminal:
- Terminal 1 (Backend Express di port 3000):
  ```bash
  npm run dev:server
  ```
- Terminal 2 (Frontend Vite di port 5173, proxy `/api` & `/uploads` ke port 3000):
  ```bash
  npm run dev:client
  ```

Atau jalankan mode **Unified Production** di satu server (port 3000):
```bash
npm run build
npm start
```
Lalu buka `http://localhost:3000`.

---

## Panduan Deploy ke Hostinger (Node.js + MySQL via Git)

1. **Buat Database MySQL di hPanel Hostinger**:
   - Catat `DB_NAME`, `DB_USER`, `DB_PASSWORD`, dan `DB_HOST` (biasanya `127.0.0.1` atau `localhost`).
2. **Push Kode ke GitHub**:
   ```bash
   git init
   git add .
   git commit -m "Initial commit WarungKu"
   git branch -M main
   git remote add origin https://github.com/lutfimuzza/warungku.git
   git push -u origin main
   ```
3. **Setup Node.js App di Hostinger**:
   - Hubungkan repository GitHub ke aplikasi Node.js Hostinger.
   - Atur **Build Command**: `npm run build`
   - Atur **Start Command**: `npm start`
   - Tambahkan **Environment Variables** sesuai `.env.example` (`PORT`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`).
4. **Folder Upload Aman saat `git pull`**:
   - Folder `storage/uploads/` sudah terdaftar di `.gitignore` sehingga foto produk yang di-upload tidak akan terhapus atau bentrok saat Anda melakukan `git pull` pembaruan kode.
