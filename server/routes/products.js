const express = require('express');
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { upload, uploadDir } = require('../middleware/upload');
const { toNumber } = require('../utils/helpers');

const router = express.Router();

// GET /api/products (Public untuk Frontstore & dipakai POS/Admin)
router.get('/', async (req, res) => {
  try {
    const { category_id, search, include_inactive } = req.query;
    let sql = `
      SELECT p.*, c.name AS category_name, c.slug AS category_slug
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `;
    const params = [];

    if (include_inactive !== 'true') {
      sql += ' AND p.is_active = TRUE';
    }
    if (category_id && category_id !== 'all') {
      sql += ' AND p.category_id = ?';
      params.push(Number(category_id));
    }
    if (search && String(search).trim() !== '') {
      const q = `%${String(search).trim()}%`;
      sql += ' AND (p.name LIKE ? OR p.sku_barcode LIKE ?)';
      params.push(q, q);
    }

    sql += ' ORDER BY p.name ASC';
    const [rows] = await pool.query(sql, params);

    const products = rows.map((p) => ({
      ...p,
      cost_price: toNumber(p.cost_price),
      sell_price: toNumber(p.sell_price),
      stock: toNumber(p.stock),
      min_stock: toNumber(p.min_stock),
      is_active: Boolean(p.is_active),
    }));

    res.json({ products });
  } catch (err) {
    console.error('Get products error:', err);
    res.status(500).json({ message: 'Gagal memuat daftar produk.' });
  }
});

// GET /api/products/movements (Admin)
router.get('/movements', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));
    const [rows] = await pool.query(
      `SELECT sm.*, p.name AS product_name, p.unit, u.name AS user_name
       FROM stock_movements sm
       JOIN products p ON sm.product_id = p.id
       LEFT JOIN users u ON sm.user_id = u.id
       ORDER BY sm.created_at DESC
       LIMIT ?`,
      [limit]
    );
    res.json({ movements: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat riwayat mutasi stok.' });
  }
});

// POST /api/products (Admin)
router.post('/', authenticateToken, requireRole('admin'), upload.single('image'), async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const {
      category_id,
      sku_barcode,
      name,
      unit,
      cost_price,
      sell_price,
      stock,
      min_stock,
      expiry_date,
      is_active,
    } = req.body;

    if (!name || String(name).trim() === '') {
      return res.status(400).json({ message: 'Nama produk wajib diisi.' });
    }

    const cleanSku = sku_barcode && String(sku_barcode).trim() !== '' ? String(sku_barcode).trim() : null;
    if (cleanSku) {
      const [dup] = await connection.query('SELECT id FROM products WHERE sku_barcode = ?', [cleanSku]);
      if (dup.length > 0) {
        return res.status(409).json({ message: 'Kode SKU/Barcode sudah terdaftar pada produk lain.' });
      }
    }

    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const initStock = Math.max(0, toNumber(stock, 0));

    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO products (category_id, sku_barcode, name, unit, cost_price, sell_price, stock, min_stock, expiry_date, image_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        category_id ? Number(category_id) : null,
        cleanSku,
        String(name).trim(),
        unit || 'pcs',
        Math.max(0, toNumber(cost_price, 0)),
        Math.max(0, toNumber(sell_price, 0)),
        initStock,
        Math.max(0, toNumber(min_stock, 5)),
        expiry_date && String(expiry_date).trim() !== '' ? expiry_date : null,
        imageUrl,
        is_active === undefined ? true : is_active === 'true' || is_active === true,
      ]
    );

    if (initStock > 0) {
      await connection.query(
        `INSERT INTO stock_movements (product_id, type, qty_change, stock_after, notes, user_id)
         VALUES (?, 'in', ?, ?, 'Stok awal produk baru', ?)`,
        [result.insertId, initStock, initStock, req.user.id]
      );
    }

    await connection.commit();
    res.status(201).json({ id: result.insertId, message: 'Produk berhasil ditambahkan.', image_url: imageUrl });
  } catch (err) {
    await connection.rollback();
    console.error('Create product error:', err);
    res.status(500).json({ message: err.message || 'Gagal menambah produk.' });
  } finally {
    connection.release();
  }
});

// PUT /api/products/:id (Admin)
router.put('/:id', authenticateToken, requireRole('admin'), upload.single('image'), async (req, res) => {
  try {
    const productId = Number(req.params.id);
    const [existingRows] = await pool.query('SELECT * FROM products WHERE id = ?', [productId]);
    if (existingRows.length === 0) {
      return res.status(404).json({ message: 'Produk tidak ditemukan.' });
    }
    const existing = existingRows[0];

    const {
      category_id,
      sku_barcode,
      name,
      unit,
      cost_price,
      sell_price,
      min_stock,
      expiry_date,
      is_active,
    } = req.body;

    if (!name || String(name).trim() === '') {
      return res.status(400).json({ message: 'Nama produk wajib diisi.' });
    }

    const cleanSku = sku_barcode && String(sku_barcode).trim() !== '' ? String(sku_barcode).trim() : null;
    if (cleanSku) {
      const [dup] = await pool.query('SELECT id FROM products WHERE sku_barcode = ? AND id != ?', [cleanSku, productId]);
      if (dup.length > 0) {
        return res.status(409).json({ message: 'Kode SKU/Barcode sudah digunakan produk lain.' });
      }
    }

    let imageUrl = existing.image_url;
    if (req.file) {
      imageUrl = `/uploads/${req.file.filename}`;
      if (existing.image_url && existing.image_url.startsWith('/uploads/')) {
        const oldPath = path.join(uploadDir, path.basename(existing.image_url));
        if (fs.existsSync(oldPath)) fs.unlink(oldPath, () => {});
      }
    }

    await pool.query(
      `UPDATE products SET
        category_id = ?,
        sku_barcode = ?,
        name = ?,
        unit = ?,
        cost_price = ?,
        sell_price = ?,
        min_stock = ?,
        expiry_date = ?,
        image_url = ?,
        is_active = ?
       WHERE id = ?`,
      [
        category_id ? Number(category_id) : null,
        cleanSku,
        String(name).trim(),
        unit || 'pcs',
        Math.max(0, toNumber(cost_price, existing.cost_price)),
        Math.max(0, toNumber(sell_price, existing.sell_price)),
        Math.max(0, toNumber(min_stock, existing.min_stock)),
        expiry_date && String(expiry_date).trim() !== '' ? expiry_date : null,
        imageUrl,
        is_active === undefined ? existing.is_active : is_active === 'true' || is_active === true,
        productId,
      ]
    );

    res.json({ message: 'Produk berhasil diperbarui.', image_url: imageUrl });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ message: err.message || 'Gagal memperbarui produk.' });
  }
});

// POST /api/products/:id/adjust - Stock Opname / Kulakan / Rusak / Expired (Admin)
router.post('/:id/adjust', authenticateToken, requireRole('admin'), async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const productId = Number(req.params.id);
    const { type, qty_change, new_stock, notes, payment_account_id, restock_cost } = req.body;
    const allowedTypes = ['in', 'opname_adjustment', 'damaged', 'expired'];

    if (!allowedTypes.includes(type)) {
      return res.status(400).json({ message: 'Tipe penyesuaian stok tidak valid.' });
    }

    await connection.beginTransaction();

    const [rows] = await connection.query('SELECT * FROM products WHERE id = ? FOR UPDATE', [productId]);
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Produk tidak ditemukan.' });
    }
    const product = rows[0];
    const currentStock = toNumber(product.stock);
    let delta = 0;

    if (type === 'opname_adjustment' && new_stock !== undefined && new_stock !== null && new_stock !== '') {
      const target = Math.max(0, toNumber(new_stock));
      delta = target - currentStock;
    } else {
      const qty = Math.abs(toNumber(qty_change, 0));
      if (qty <= 0) {
        await connection.rollback();
        return res.status(400).json({ message: 'Jumlah perubahan stok harus lebih dari 0.' });
      }
      delta = type === 'in' ? qty : -qty;
    }

    const stockAfter = Math.max(0, currentStock + delta);
    await connection.query('UPDATE products SET stock = ? WHERE id = ?', [stockAfter, productId]);

    await connection.query(
      `INSERT INTO stock_movements (product_id, type, qty_change, stock_after, notes, user_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [productId, type, delta, stockAfter, notes || `Penyesuaian (${type})`, req.user.id]
    );

    // Opsional: jika kulakan (in) dan ada biaya kulakan + akun pembayaran dipilih, catat cash_flow keluar
    const totalCost = toNumber(restock_cost, 0);
    if (type === 'in' && payment_account_id && totalCost > 0) {
      await connection.query('UPDATE payment_accounts SET balance = balance - ? WHERE id = ?', [
        totalCost,
        Number(payment_account_id),
      ]);
      await connection.query(
        `INSERT INTO cash_flows (payment_account_id, type, category, amount, description, reference_id)
         VALUES (?, 'out', 'restock', ?, ?, ?)`,
        [
          Number(payment_account_id),
          totalCost,
          `Kulakan ${product.name} (+${delta} ${product.unit})`,
          `PROD-${productId}`,
        ]
      );
    }

    await connection.commit();
    res.json({ message: 'Stok produk berhasil disesuaikan.', stock_after: stockAfter });
  } catch (err) {
    await connection.rollback();
    console.error('Adjust stock error:', err);
    res.status(500).json({ message: 'Gagal menyesuaikan stok.' });
  } finally {
    connection.release();
  }
});

// DELETE /api/products/:id (Admin)
router.delete('/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const productId = Number(req.params.id);
    await pool.query('UPDATE products SET is_active = FALSE WHERE id = ?', [productId]);
    res.json({ message: 'Produk dinonaktifkan dari katalog.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menonaktifkan produk.' });
  }
});

module.exports = router;
