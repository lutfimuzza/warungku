-- Skema Database MySQL untuk WarungKu (Single-Server Unified)
-- Jalankan file ini atau biarkan server/config/db.js menginisialisasi otomatis saat startup.

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'kasir') NOT NULL DEFAULT 'kasir',
  permissions TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY DEFAULT 1,
  store_name VARCHAR(120) NOT NULL DEFAULT 'Warung Berkah',
  store_address TEXT,
  whatsapp_number VARCHAR(30) DEFAULT '6281234567890',
  frontstore_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  open_hours VARCHAR(100) DEFAULT '07:00 - 21:00 WIB',
  delivery_fee DECIMAL(15, 2) NOT NULL DEFAULT 5000.00,
  logo_url VARCHAR(255) NULL,
  favicon_url VARCHAR(255) NULL,
  receipt_paper_size ENUM('58mm', '80mm') NOT NULL DEFAULT '58mm',
  receipt_header VARCHAR(255) NULL,
  receipt_footer TEXT NULL,
  receipt_show_logo BOOLEAN NOT NULL DEFAULT TRUE,
  receipt_auto_print BOOLEAN NOT NULL DEFAULT FALSE,
  hero_badge VARCHAR(150) DEFAULT 'Belanja Harian Cepat & Terpercaya',
  hero_title VARCHAR(255) DEFAULT 'Semua kebutuhan dapur & rumah tangga, siap diambil atau diantar.',
  hero_subtitle TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NULL,
  sku_barcode VARCHAR(80) NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
  cost_price DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  sell_price DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  stock DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  min_stock DECIMAL(12, 2) NOT NULL DEFAULT 5.00,
  expiry_date DATE NULL,
  image_url VARCHAR(255) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_accounts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  type ENUM('cash', 'bank', 'non_bank') NOT NULL,
  account_number VARCHAR(80) NULL,
  balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_uuid VARCHAR(64) NOT NULL UNIQUE,
  invoice_number VARCHAR(50) NOT NULL UNIQUE,
  source ENUM('pos', 'online') NOT NULL DEFAULT 'pos',
  user_id INT NULL,
  customer_name VARCHAR(120) NULL,
  customer_phone VARCHAR(30) NULL,
  customer_address TEXT NULL,
  fulfillment_type ENUM('pickup', 'delivery', 'walkin') NOT NULL DEFAULT 'walkin',
  payment_method ENUM('cash', 'non_cash', 'kasbon') NOT NULL DEFAULT 'cash',
  payment_account_id INT NULL,
  subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  discount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  delivery_fee DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  amount_paid DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  change_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  status ENUM('pending', 'processing', 'completed', 'cancelled') NOT NULL DEFAULT 'completed',
  kasbon_status ENUM('unpaid', 'partial', 'paid') NULL DEFAULT NULL,
  paid_kasbon_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tx_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tx_account FOREIGN KEY (payment_account_id) REFERENCES payment_accounts(id) ON DELETE SET NULL,
  INDEX idx_tx_created_at (created_at),
  INDEX idx_tx_source_status (source, status),
  INDEX idx_tx_kasbon (payment_method, kasbon_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transaction_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT NOT NULL,
  product_id INT NULL,
  product_name VARCHAR(150) NOT NULL,
  qty DECIMAL(12, 2) NOT NULL DEFAULT 1.00,
  cost_price_snapshot DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  sell_price_snapshot DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  CONSTRAINT fk_txitems_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  CONSTRAINT fk_txitems_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kasbon_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT NOT NULL,
  payment_account_id INT NOT NULL,
  amount DECIMAL(15, 2) NOT NULL,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_kasbon_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  CONSTRAINT fk_kasbon_account FOREIGN KEY (payment_account_id) REFERENCES payment_accounts(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  type ENUM('in', 'out', 'opname_adjustment', 'damaged', 'expired') NOT NULL,
  qty_change DECIMAL(12, 2) NOT NULL,
  stock_after DECIMAL(12, 2) NOT NULL,
  notes TEXT NULL,
  user_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_stock_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_stock_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_stock_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cash_flows (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_account_id INT NOT NULL,
  type ENUM('in', 'out') NOT NULL,
  category ENUM('sales', 'kasbon_payment', 'restock', 'operational', 'shift_adjustment') NOT NULL,
  amount DECIMAL(15, 2) NOT NULL,
  description TEXT NULL,
  reference_id VARCHAR(64) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cf_account FOREIGN KEY (payment_account_id) REFERENCES payment_accounts(id) ON DELETE RESTRICT,
  INDEX idx_cf_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shifts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  opened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMP NULL,
  opening_cash DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  expected_cash DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  actual_cash DECIMAL(15, 2) NULL,
  difference DECIMAL(15, 2) NULL,
  notes TEXT NULL,
  status ENUM('open', 'closed') NOT NULL DEFAULT 'open',
  CONSTRAINT fk_shift_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
