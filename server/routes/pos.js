const express = require('express');
const crypto = require('crypto');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { generateInvoiceNumber, toNumber } = require('../utils/helpers');

const router = express.Router();

// GET /api/pos/shifts/current
router.get('/shifts/current', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM shifts WHERE user_id = ? AND status = 'open' ORDER BY opened_at DESC LIMIT 1",
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.json({ shift: null });
    }
    const shift = rows[0];

    // Hitung total penjualan tunai sejak shift dibuka oleh kasir ini
    const [cashSales] = await pool.query(
      `SELECT COALESCE(SUM(total), 0) AS total_cash_sales
       FROM transactions
       WHERE user_id = ? AND source = 'pos' AND payment_method = 'cash' AND status = 'completed' AND created_at >= ?`,
      [req.user.id, shift.opened_at]
    );
    const totalCashSales = toNumber(cashSales[0].total_cash_sales);
    const expectedCash = toNumber(shift.opening_cash) + totalCashSales;

    res.json({
      shift: {
        ...shift,
        opening_cash: toNumber(shift.opening_cash),
        total_cash_sales: totalCashSales,
        expected_cash: expectedCash,
      },
    });
  } catch (err) {
    console.error('Get current shift error:', err);
    res.status(500).json({ message: 'Gagal memeriksa status shift kasir.' });
  }
});

// POST /api/pos/shifts/open
router.post('/shifts/open', authenticateToken, async (req, res) => {
  try {
    const [existing] = await pool.query(
      "SELECT id FROM shifts WHERE user_id = ? AND status = 'open' LIMIT 1",
      [req.user.id]
    );
    if (existing.length > 0) {
      return res.status(400).json({ message: 'Anda masih memiliki shift kasir yang aktif.' });
    }

    const openingCash = Math.max(0, toNumber(req.body.opening_cash, 0));
    const [result] = await pool.query(
      "INSERT INTO shifts (user_id, opening_cash, expected_cash, status) VALUES (?, ?, ?, 'open')",
      [req.user.id, openingCash, openingCash]
    );

    const [rows] = await pool.query('SELECT * FROM shifts WHERE id = ?', [result.insertId]);
    res.status(201).json({ shift: rows[0], message: 'Shift kasir berhasil dibuka.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal membuka shift kasir.' });
  }
});

// POST /api/pos/shifts/close
router.post('/shifts/close', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { actual_cash, notes } = req.body;
    const actualCash = Math.max(0, toNumber(actual_cash, 0));

    await connection.beginTransaction();

    const [rows] = await connection.query(
      "SELECT * FROM shifts WHERE user_id = ? AND status = 'open' ORDER BY opened_at DESC LIMIT 1 FOR UPDATE",
      [req.user.id]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: 'Tidak ada shift kasir yang sedang aktif.' });
    }
    const shift = rows[0];

    const [cashSales] = await connection.query(
      `SELECT COALESCE(SUM(total), 0) AS total_cash_sales
       FROM transactions
       WHERE user_id = ? AND source = 'pos' AND payment_method = 'cash' AND status = 'completed' AND created_at >= ?`,
      [req.user.id, shift.opened_at]
    );
    const totalCashSales = toNumber(cashSales[0].total_cash_sales);
    const expectedCash = toNumber(shift.opening_cash) + totalCashSales;
    const difference = actualCash - expectedCash;

    await connection.query(
      `UPDATE shifts SET closed_at = NOW(), expected_cash = ?, actual_cash = ?, difference = ?, notes = ?, status = 'closed'
       WHERE id = ?`,
      [expectedCash, actualCash, difference, notes || null, shift.id]
    );

    await connection.commit();
    res.json({
      message: 'Shift kasir berhasil ditutup.',
      summary: {
        opening_cash: toNumber(shift.opening_cash),
        total_cash_sales: totalCashSales,
        expected_cash: expectedCash,
        actual_cash: actualCash,
        difference,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error('Close shift error:', err);
    res.status(500).json({ message: 'Gagal menutup shift kasir.' });
  } finally {
    connection.release();
  }
});

// GET /api/pos/shifts (Admin)
router.get('/shifts', authenticateToken, requireRole('admin'), async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, u.name AS user_name
       FROM shifts s
       JOIN users u ON s.user_id = u.id
       ORDER BY s.opened_at DESC
       LIMIT 100`
    );
    res.json({ shifts: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat riwayat shift.' });
  }
});

// POST /api/pos/checkout - Transaksi POS langsung (online)
router.post('/checkout', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const {
      client_uuid,
      items,
      payment_method,
      payment_account_id,
      discount,
      amount_paid,
      customer_name,
      customer_phone,
      notes,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Keranjang kasir kosong.' });
    }
    if (!['cash', 'non_cash', 'kasbon'].includes(payment_method)) {
      return res.status(400).json({ message: 'Metode pembayaran tidak valid.' });
    }
    if (payment_method === 'kasbon') {
      if (!customer_name || !String(customer_name).trim() || !customer_phone || !String(customer_phone).trim()) {
        return res.status(400).json({ message: 'Transaksi Kasbon wajib mengisi Nama dan No. HP pelanggan.' });
      }
    } else if (!payment_account_id) {
      return res.status(400).json({ message: 'Pilih akun pembayaran terlebih dahulu.' });
    }

    const txUuid = client_uuid || crypto.randomUUID();

    await connection.beginTransaction();

    // Cek idempotensi jika client_uuid sudah pernah diproses
    const [existingTx] = await connection.query('SELECT * FROM transactions WHERE client_uuid = ?', [txUuid]);
    if (existingTx.length > 0) {
      await connection.rollback();
      return res.json({
        message: 'Transaksi sudah tercatat sebelumnya.',
        transaction: existingTx[0],
        already_synced: true,
      });
    }

    let subtotal = 0;
    const resolvedItems = [];

    for (const item of items) {
      const qty = toNumber(item.qty, 0);
      if (qty <= 0) continue;

      const [prodRows] = await connection.query(
        'SELECT id, name, cost_price, sell_price, stock FROM products WHERE id = ? FOR UPDATE',
        [Number(item.product_id)]
      );
      if (prodRows.length === 0) {
        await connection.rollback();
        return res.status(400).json({ message: `Produk ID ${item.product_id} tidak ditemukan.` });
      }
      const prod = prodRows[0];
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
        current_stock: toNumber(prod.stock),
      });
    }

    if (resolvedItems.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: 'Tidak ada item valid.' });
    }

    const cleanDiscount = Math.max(0, toNumber(discount, 0));
    const total = Math.max(0, subtotal - cleanDiscount);
    const paid = payment_method === 'kasbon' ? 0 : Math.max(total, toNumber(amount_paid, total));
    const changeAmount = payment_method === 'cash' ? Math.max(0, paid - total) : 0;
    const invoiceNumber = generateInvoiceNumber('pos');
    const kasbonStatus = payment_method === 'kasbon' ? 'unpaid' : null;
    const accountId = payment_method === 'kasbon' ? null : Number(payment_account_id);

    const [txRes] = await connection.query(
      `INSERT INTO transactions (
        client_uuid, invoice_number, source, user_id, customer_name, customer_phone,
        fulfillment_type, payment_method, payment_account_id, subtotal, discount, delivery_fee, total,
        amount_paid, change_amount, status, kasbon_status, paid_kasbon_amount, notes
      ) VALUES (?, ?, 'pos', ?, ?, ?, 'walkin', ?, ?, ?, ?, 0, ?, ?, ?, 'completed', ?, 0, ?)`,
      [
        txUuid,
        invoiceNumber,
        req.user.id,
        customer_name ? String(customer_name).trim() : null,
        customer_phone ? String(customer_phone).trim() : null,
        payment_method,
        accountId,
        subtotal,
        cleanDiscount,
        total,
        paid,
        changeAmount,
        kasbonStatus,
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

      const stockAfter = Math.max(0, ri.current_stock - ri.qty);
      await connection.query('UPDATE products SET stock = ? WHERE id = ?', [stockAfter, ri.product_id]);
      await connection.query(
        `INSERT INTO stock_movements (product_id, type, qty_change, stock_after, notes, user_id)
         VALUES (?, 'out', ?, ?, ?, ?)`,
        [ri.product_id, -ri.qty, stockAfter, `Penjualan POS ${invoiceNumber}`, req.user.id]
      );
    }

    if (payment_method !== 'kasbon' && accountId) {
      await connection.query('UPDATE payment_accounts SET balance = balance + ? WHERE id = ?', [total, accountId]);
      await connection.query(
        `INSERT INTO cash_flows (payment_account_id, type, category, amount, description, reference_id)
         VALUES (?, 'in', 'sales', ?, ?, ?)`,
        [accountId, total, `Penjualan POS ${invoiceNumber}`, invoiceNumber]
      );
    }

    await connection.commit();

    res.status(201).json({
      message: 'Transaksi berhasil disimpan.',
      transaction: {
        id: txId,
        client_uuid: txUuid,
        invoice_number: invoiceNumber,
        subtotal,
        discount: cleanDiscount,
        total,
        amount_paid: paid,
        change_amount: changeAmount,
        payment_method,
        customer_name: customer_name || null,
        customer_phone: customer_phone || null,
        created_at: new Date().toISOString(),
        items: resolvedItems,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error('POS checkout error:', err);
    res.status(500).json({ message: 'Gagal menyimpan transaksi POS.' });
  } finally {
    connection.release();
  }
});

module.exports = router;
