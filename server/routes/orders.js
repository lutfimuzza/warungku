const express = require('express');
const crypto = require('crypto');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { generateInvoiceNumber, toNumber } = require('../utils/helpers');

const router = express.Router();

// POST /api/orders - Endpoint publik Frontstore (cek frontstore_enabled!)
router.post('/', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const [setRows] = await connection.query('SELECT * FROM settings WHERE id = 1');
    const settings = setRows[0];

    if (!settings || !settings.frontstore_enabled) {
      return res.status(403).json({ message: 'Frontstore sedang dinonaktifkan. Pemesanan online tidak tersedia.' });
    }
    if (!settings.is_open) {
      return res.status(400).json({ message: 'Maaf, warung sedang tutup saat ini.' });
    }

    const {
      customer_name,
      customer_phone,
      customer_address,
      fulfillment_type,
      payment_method,
      payment_account_id,
      items,
      notes,
    } = req.body;

    if (!customer_name || !String(customer_name).trim() || !customer_phone || !String(customer_phone).trim()) {
      return res.status(400).json({ message: 'Nama dan nomor WhatsApp wajib diisi.' });
    }
    if (!['pickup', 'delivery'].includes(fulfillment_type)) {
      return res.status(400).json({ message: 'Pilih metode pengambilan: Ambil di Warung atau Antar ke Rumah.' });
    }
    if (fulfillment_type === 'delivery' && (!customer_address || !String(customer_address).trim())) {
      return res.status(400).json({ message: 'Alamat pengantaran wajib diisi untuk layanan antar.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Keranjang belanja masih kosong.' });
    }
    if (!['cash', 'non_cash'].includes(payment_method)) {
      return res.status(400).json({ message: 'Metode pembayaran tidak valid.' });
    }

    await connection.beginTransaction();

    let subtotal = 0;
    const resolvedItems = [];

    for (const item of items) {
      const qty = toNumber(item.qty, 0);
      if (qty <= 0) continue;

      const [prodRows] = await connection.query(
        'SELECT id, name, cost_price, sell_price, stock, is_active FROM products WHERE id = ? AND is_active = TRUE',
        [Number(item.product_id)]
      );
      if (prodRows.length === 0) {
        await connection.rollback();
        return res.status(400).json({ message: 'Salah satu produk tidak ditemukan atau sudah tidak tersedia.' });
      }
      const prod = prodRows[0];
      if (toNumber(prod.stock) < qty) {
        await connection.rollback();
        return res.status(400).json({ message: `Stok "${prod.name}" tidak mencukupi (tersisa ${prod.stock}).` });
      }

      const sellPrice = toNumber(prod.sell_price);
      const itemSub = sellPrice * qty;
      subtotal += itemSub;

      resolvedItems.push({
        product_id: prod.id,
        product_name: prod.name,
        qty,
        cost_price_snapshot: toNumber(prod.cost_price),
        sell_price_snapshot: sellPrice,
        subtotal: itemSub,
      });
    }

    if (resolvedItems.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: 'Tidak ada item valid dalam pesanan.' });
    }

    const deliveryFee = fulfillment_type === 'delivery' ? toNumber(settings.delivery_fee, 0) : 0;
    const total = subtotal + deliveryFee;
    const invoiceNumber = generateInvoiceNumber('online');
    const clientUuid = crypto.randomUUID();

    // Tentukan payment_account_id default jika cash (ambil akun cash pertama)
    let resolvedAccountId = payment_account_id ? Number(payment_account_id) : null;
    if (!resolvedAccountId && payment_method === 'cash') {
      const [cashAcc] = await connection.query(
        "SELECT id FROM payment_accounts WHERE type = 'cash' AND is_active = TRUE ORDER BY id ASC LIMIT 1"
      );
      if (cashAcc.length > 0) resolvedAccountId = cashAcc[0].id;
    }

    const [txRes] = await connection.query(
      `INSERT INTO transactions (
        client_uuid, invoice_number, source, user_id, customer_name, customer_phone, customer_address,
        fulfillment_type, payment_method, payment_account_id, subtotal, discount, delivery_fee, total,
        amount_paid, change_amount, status, notes
      ) VALUES (?, ?, 'online', NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, 0, 'pending', ?)`,
      [
        clientUuid,
        invoiceNumber,
        String(customer_name).trim(),
        String(customer_phone).trim(),
        customer_address ? String(customer_address).trim() : null,
        fulfillment_type,
        payment_method,
        resolvedAccountId,
        subtotal,
        deliveryFee,
        total,
        notes ? String(notes).trim() : null,
      ]
    );

    const txId = txRes.insertId;
    for (const ri of resolvedItems) {
      await connection.query(
        `INSERT INTO transaction_items (transaction_id, product_id, product_name, qty, cost_price_snapshot, sell_price_snapshot, subtotal)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [txId, ri.product_id, ri.product_name, ri.qty, ri.cost_price_snapshot, ri.sell_price_snapshot, ri.subtotal]
      );
    }

    await connection.commit();

    res.status(201).json({
      message: 'Pesanan berhasil dibuat!',
      order: {
        id: txId,
        invoice_number: invoiceNumber,
        subtotal,
        delivery_fee: deliveryFee,
        total,
        status: 'pending',
        items: resolvedItems,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error('Create online order error:', err);
    res.status(500).json({ message: 'Gagal memproses pesanan online.' });
  } finally {
    connection.release();
  }
});

// GET /api/orders - Daftar pesanan online (Admin)
router.get('/', authenticateToken, requireRole('admin', 'kasir'), async (req, res) => {
  try {
    const { status } = req.query;
    let sql = `
      SELECT t.*, pa.name AS payment_account_name
      FROM transactions t
      LEFT JOIN payment_accounts pa ON t.payment_account_id = pa.id
      WHERE t.source = 'online'
    `;
    const params = [];
    if (status && status !== 'all') {
      sql += ' AND t.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY t.created_at DESC LIMIT 150';

    const [orders] = await pool.query(sql, params);
    if (orders.length === 0) {
      return res.json({ orders: [] });
    }

    const ids = orders.map((o) => o.id);
    const [items] = await pool.query('SELECT * FROM transaction_items WHERE transaction_id IN (?)', [ids]);
    const itemMap = {};
    for (const it of items) {
      if (!itemMap[it.transaction_id]) itemMap[it.transaction_id] = [];
      itemMap[it.transaction_id].push(it);
    }

    const result = orders.map((o) => ({
      ...o,
      subtotal: toNumber(o.subtotal),
      delivery_fee: toNumber(o.delivery_fee),
      total: toNumber(o.total),
      items: itemMap[o.id] || [],
    }));

    res.json({ orders: result });
  } catch (err) {
    console.error('Get orders error:', err);
    res.status(500).json({ message: 'Gagal memuat daftar pesanan online.' });
  }
});

// PATCH /api/orders/:id/status - Ubah status pesanan online (Admin)
router.patch('/:id/status', authenticateToken, requireRole('admin', 'kasir'), async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const orderId = Number(req.params.id);
    const { status, payment_account_id } = req.body;
    const allowed = ['pending', 'processing', 'completed', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: 'Status pesanan tidak valid.' });
    }

    await connection.beginTransaction();

    const [txRows] = await connection.query('SELECT * FROM transactions WHERE id = ? AND source = "online" FOR UPDATE', [
      orderId,
    ]);
    if (txRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Pesanan tidak ditemukan.' });
    }
    const tx = txRows[0];

    if (tx.status === 'completed' || tx.status === 'cancelled') {
      await connection.rollback();
      return res.status(400).json({ message: `Pesanan yang sudah ${tx.status} tidak dapat diubah lagi.` });
    }

    // Jika berubah menjadi completed: potong stok, catat stock_movements, tambah saldo akun & catat cash_flows
    if (status === 'completed') {
      const [items] = await connection.query('SELECT * FROM transaction_items WHERE transaction_id = ?', [orderId]);
      for (const item of items) {
        if (!item.product_id) continue;
        const [pRows] = await connection.query('SELECT stock FROM products WHERE id = ? FOR UPDATE', [item.product_id]);
        if (pRows.length > 0) {
          const currentStock = toNumber(pRows[0].stock);
          const stockAfter = Math.max(0, currentStock - toNumber(item.qty));
          await connection.query('UPDATE products SET stock = ? WHERE id = ?', [stockAfter, item.product_id]);
          await connection.query(
            `INSERT INTO stock_movements (product_id, type, qty_change, stock_after, notes, user_id)
             VALUES (?, 'out', ?, ?, ?, ?)`,
            [item.product_id, -toNumber(item.qty), stockAfter, `Pesanan Online ${tx.invoice_number}`, req.user.id]
          );
        }
      }

      let targetAccId = payment_account_id ? Number(payment_account_id) : tx.payment_account_id;
      if (!targetAccId) {
        const [cashAcc] = await connection.query(
          "SELECT id FROM payment_accounts WHERE type = 'cash' AND is_active = TRUE ORDER BY id ASC LIMIT 1"
        );
        if (cashAcc.length > 0) targetAccId = cashAcc[0].id;
      }

      const totalAmount = toNumber(tx.total);
      if (targetAccId) {
        await connection.query('UPDATE payment_accounts SET balance = balance + ? WHERE id = ?', [
          totalAmount,
          targetAccId,
        ]);
        await connection.query(
          `INSERT INTO cash_flows (payment_account_id, type, category, amount, description, reference_id)
           VALUES (?, 'in', 'sales', ?, ?, ?)`,
          [targetAccId, totalAmount, `Penjualan Online ${tx.invoice_number} (${tx.customer_name})`, tx.invoice_number]
        );
      }

      await connection.query(
        'UPDATE transactions SET status = ?, payment_account_id = ?, amount_paid = ?, user_id = ? WHERE id = ?',
        [status, targetAccId, totalAmount, req.user.id, orderId]
      );
    } else {
      await connection.query('UPDATE transactions SET status = ? WHERE id = ?', [status, orderId]);
    }

    await connection.commit();
    res.json({ message: `Status pesanan diperbarui menjadi ${status}.` });
  } catch (err) {
    await connection.rollback();
    console.error('Update order status error:', err);
    res.status(500).json({ message: 'Gagal memperbarui status pesanan.' });
  } finally {
    connection.release();
  }
});

module.exports = router;
