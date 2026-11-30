# Kopi Nusantara POS — Aplikasi Kasir Kafe (Next.js + Database)

Aplikasi kasir kafe fullstack berbasis **Next.js (App Router)**, **Tailwind CSS**, dan **LibSQL / Turso (SQLite Cloud)** yang dirancang dengan alur operasional mirip **Odoo POS Restaurant**, siap di-push ke GitHub dan di-deploy ke Vercel.

## Fitur Utama
1. **Login & Dashboard Admin (`/login`, `/admin`)**
   - Login default Admin: username `admin`, password `qwerty`
   - Login default Kasir: username `kasir`, password `kasir123`
   - Laporan Omzet, Rata-rata Struk, Pajak & Service Charge, Uang Tip, Produk Terlaris, Metode Pembayaran, dan Cetak Struk.
   - Manajemen Menu, Paket Kombo, Denah Meja, Tarif Pajak Dine-In vs Takeaway, Happy Hour, Promo, Member Loyalitas, dan Gift Card.
2. **Denah Lantai & Manajemen Meja (`/pos`)**
   - Tata letak meja visual multi-lantai (*Lantai 1 - Main Hall*, *Lantai 2 - Rooftop*).
   - Status meja real-time: **Kosong**, **Terisi**, dan **Butuh Layanan**.
   - **Pindah Meja** dan **Gabung Pesanan Antar-Meja**, serta mode **Takeaway**.
3. **Self-Ordering QR Pelanggan (`/order/[tableId]`)**
   - Setiap meja memiliki QR Code unik yang dapat di-scan atau dibuka pelanggan untuk pesan mandiri, memanggil pelayan, dan membayar via QRIS.
4. **Preparation Display System — Bar & Dapur (`/kds`)**
   - Tiket pesanan otomatis terpisah antara **Stasiun Bar (Barista)** dan **Stasiun Dapur (Kitchen)** lengkap dengan catatan khusus (*Less Sugar*, *Extra Shot*, dll) serta cetak tiket stasiun.
5. **Split Bill, Tip, Pajak Berbeda, Promo, Loyalitas & Gift Card**
   - Pisah tagihan berdasarkan **Item** atau **Bagi Rata per Orang**.
   - Pajak & biaya layanan otomatis berbeda antara **Dine-In** dan **Takeaway**.
   - Poin member, Happy Hour, kode promo, paket kombo, dan saldo Gift Card.
6. **Mode Offline & Auto-Sync**
   - Kasir tetap dapat mencatat dan menyelesaikan pembayaran saat internet terputus (atau pakai tombol simulasi **Mode Offline** di header), lalu data otomatis tersinkronisasi ke database saat kembali online.

## Menjalankan Secara Lokal
```bash
npm install
npm run dev
```
Buka `http://localhost:3000`. Database SQLite lokal otomatis dibuat dan diisi data awal di `data/cafe.db`.

## Cara Push ke GitHub & Deploy ke Vercel
1. Buat repository baru di GitHub.
2. Jalankan perintah berikut di folder proyek:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Kopi Nusantara POS"
   git branch -M main
   git remote add origin https://github.com/USERNAME/REPO_ANDA.git
   git push -u origin main
   ```
3. Buka [vercel.com](https://vercel.com) -> **Add New Project** -> pilih repository GitHub Anda.
4. *(Untuk penyimpanan permanen di Vercel)*: Buat database gratis di **Turso** (`turso.tech`) atau melalui **Vercel Marketplace -> Turso**, lalu tambahkan Environment Variables di Vercel:
   - `DATABASE_URL` = `libsql://nama-db-anda.turso.io`
   - `DATABASE_AUTH_TOKEN` = `token-turso-anda`
   - `AUTH_SECRET` = string acak rahasia Anda
5. Klik **Deploy**.
