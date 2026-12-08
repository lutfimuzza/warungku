const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'dbwarungku',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  multipleStatements: true,
  decimalNumbers: true,
});

/**
 * Menjalankan schema.sql jika tabel belum ada, lalu mengisi seeder awal
 * (Admin default, Kasir default, Settings, Kategori, Akun Pembayaran, dan contoh produk).
 */
async function initDatabase() {
  const connection = await pool.getConnection();
  try {
    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await connection.query(schemaSql);

    // Migrasi kolom tambahan secara aman jika tabel sudah ada sebelumnya
    const migrations = [
      ['users', 'permissions', 'ALTER TABLE users ADD COLUMN permissions TEXT NULL AFTER role'],
      ['settings', 'logo_url', 'ALTER TABLE settings ADD COLUMN logo_url VARCHAR(255) NULL'],
      ['settings', 'favicon_url', 'ALTER TABLE settings ADD COLUMN favicon_url VARCHAR(255) NULL'],
      ['settings', 'receipt_paper_size', "ALTER TABLE settings ADD COLUMN receipt_paper_size ENUM('58mm', '80mm') NOT NULL DEFAULT '58mm'"],
      ['settings', 'receipt_header', 'ALTER TABLE settings ADD COLUMN receipt_header VARCHAR(255) NULL'],
      ['settings', 'receipt_footer', 'ALTER TABLE settings ADD COLUMN receipt_footer TEXT NULL'],
      ['settings', 'receipt_show_logo', 'ALTER TABLE settings ADD COLUMN receipt_show_logo BOOLEAN NOT NULL DEFAULT TRUE'],
      ['settings', 'receipt_auto_print', 'ALTER TABLE settings ADD COLUMN receipt_auto_print BOOLEAN NOT NULL DEFAULT FALSE'],
      ['settings', 'hero_badge', "ALTER TABLE settings ADD COLUMN hero_badge VARCHAR(150) DEFAULT 'Belanja Harian Cepat & Terpercaya'"],
      ['settings', 'hero_title', "ALTER TABLE settings ADD COLUMN hero_title VARCHAR(255) DEFAULT 'Semua kebutuhan dapur & rumah tangga, siap diambil atau diantar.'"],
      ['settings', 'hero_subtitle', 'ALTER TABLE settings ADD COLUMN hero_subtitle TEXT NULL'],
    ];

    for (const [table, col, alterSql] of migrations) {
      const [cols] = await connection.query(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, col]
      );
      if (cols[0].cnt === 0) {
        await connection.query(alterSql);
      }
    }

    // Pastikan kolom logo_url & favicon_url bertipe MEDIUMTEXT agar dapat menyimpan Data URI Base64 (tahan redeploy)
    await connection.query('ALTER TABLE settings MODIFY COLUMN logo_url MEDIUMTEXT NULL, MODIFY COLUMN favicon_url MEDIUMTEXT NULL');

    // 1. Seed Users jika masih kosong
    const [users] = await connection.query('SELECT COUNT(*) AS cnt FROM users');
    if (users[0].cnt === 0) {
      const adminHash = await bcrypt.hash('admin123', 10);
      const kasirHash = await bcrypt.hash('kasir123', 10);
      await connection.query(
        'INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
        ['Pemilik Warung', 'admin', adminHash, 'admin', 'Kasir Utama', 'kasir', kasirHash, 'kasir']
      );
      console.log('[Seeder] Akun default dibuat: admin/admin123 dan kasir/kasir123');
    }

    // 2. Seed Settings jika masih kosong
    const [settings] = await connection.query('SELECT COUNT(*) AS cnt FROM settings');
    if (settings[0].cnt === 0) {
      await connection.query(
        `INSERT INTO settings (id, store_name, store_address, whatsapp_number, frontstore_enabled, is_open, open_hours, delivery_fee)
         VALUES (1, ?, ?, ?, TRUE, TRUE, ?, ?)`,
        [
          'Warung Berkah',
          'Jl. Melati No. 12, RT 03/RW 02, Kelurahan Sukamaju',
          '6281234567890',
          '07:00 - 21:00 WIB',
          5000,
        ]
      );
      console.log('[Seeder] Pengaturan warung default dibuat.');
    }

    // 3. Seed Payment Accounts jika masih kosong
    const [accounts] = await connection.query('SELECT COUNT(*) AS cnt FROM payment_accounts');
    if (accounts[0].cnt === 0) {
      await connection.query(
        `INSERT INTO payment_accounts (name, type, account_number, balance, is_active) VALUES
         ('Kas Laci Tunai', 'cash', NULL, 500000.00, TRUE),
         ('Bank BCA', 'bank', '1234567890 a.n. Pemilik Warung', 0.00, TRUE),
         ('Bank BRI', 'bank', '0987654321098 a.n. Pemilik Warung', 0.00, TRUE),
         ('QRIS Warung', 'non_bank', 'NMID: ID1029384756', 0.00, TRUE),
         ('DANA', 'non_bank', '081234567890 a.n. Pemilik Warung', 0.00, TRUE)`
      );
      console.log('[Seeder] Master akun pembayaran awal dibuat.');
    }

    // 4. Seed Categories jika masih kosong
    const [categories] = await connection.query('SELECT COUNT(*) AS cnt FROM categories');
    if (categories[0].cnt === 0) {
      await connection.query(
        `INSERT INTO categories (name, slug) VALUES
         ('Sembako', 'sembako'),
         ('Minuman', 'minuman'),
         ('Makanan Ringan', 'makanan-ringan'),
         ('Kebutuhan Rumah', 'kebutuhan-rumah'),
         ('Bumbu Dapur', 'bumbu-dapur')`
      );
      console.log('[Seeder] Kategori awal dibuat.');
    }

    // 5. Seed Contoh Produk jika masih kosong
    const [products] = await connection.query('SELECT COUNT(*) AS cnt FROM products');
    if (products[0].cnt === 0) {
      const [catRows] = await connection.query('SELECT id, slug FROM categories');
      const catMap = Object.fromEntries(catRows.map((c) => [c.slug, c.id]));

      const sampleProducts = [
        [catMap['sembako'], '8991002101111', 'Beras Premium Pandan Wangi', 'kg', 13500, 15500, 50, 10, null],
        [catMap['sembako'], '8991002101112', 'Minyak Goreng Kemasan 1L', 'botol', 15500, 18000, 24, 6, null],
        [catMap['sembako'], '8991002101113', 'Gula Pasir Putih 1kg', 'pack', 15000, 17500, 30, 5, null],
        [catMap['sembako'], '8991002101114', 'Telur Ayam Negeri', 'kg', 25000, 28500, 15, 5, null],
        [catMap['minuman'], '8992761112011', 'Air Mineral 600ml', 'botol', 2200, 3500, 48, 12, null],
        [catMap['minuman'], '8992761112012', 'Teh Celup Kotak Isi 25', 'pack', 5500, 7500, 20, 5, null],
        [catMap['minuman'], '8992761112013', 'Kopi Sachet Kapal Api Mix (Renceng)', 'pack', 12000, 15000, 18, 4, null],
        [catMap['makanan-ringan'], '8998866200101', 'Mi Instan Goreng', 'pcs', 2600, 3500, 80, 20, null],
        [catMap['kebutuhan-rumah'], '8999999001234', 'Sabun Cuci Piring 750ml', 'botol', 11000, 14000, 14, 4, null],
        [catMap['bumbu-dapur'], '8992775210001', 'Kecap Manis Botol 275ml', 'botol', 13000, 16000, 12, 3, null],
      ];

      await connection.query(
        `INSERT INTO products (category_id, sku_barcode, name, unit, cost_price, sell_price, stock, min_stock, expiry_date)
         VALUES ?`,
        [sampleProducts]
      );
      console.log('[Seeder] 10 produk contoh berhasil ditambahkan.');
    }
  } finally {
    connection.release();
  }
}

module.exports = { pool, initDatabase };
