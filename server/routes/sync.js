const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken } = require('../middleware/auth');
const { generateInvoiceNumber, toNumber } = require('../utils/helpers');

const router = express.Router();

// POST /api/sync/transactions - Sinkronisasi transaksi offline dari IndexedDB (Idempotent via client_uuid)
router.post('/transactions', authenticateToken, async (req, res) => {
  const payloadList = Array.isArray(req.body.transactions) ? req.body.transactions : [req.body];
  const results = [];

  for (const txData of payloadList) {
    if (!txData || !txData.client_uuid || !Array.isArray(txData.items) || txData.items.length === 0) {
      results.push({ client_uuid: txData?.client_uuid || null, status: 'invalid', message: 'Data transaksi tidak lengkap.' });
      continue;
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Cek idempotensi: jika client_uuid sudah ada di DB, abaikan agar tidak dobel
      const [existing] = await connection.query('SELECT id, invoice_number FROM transactions WHERE client_uuid = ?', [
        txData.client_uuid,
      ]);
      if (existing.length > 0) {
        await connection.rollback();
        results.push({
          client_uuid: txData.client_uuid,
          status: 'already_synced',
          invoice_number: existing[0].invoice_number,
        });
        continue;
      }

      let subtotal = 0;
      const resolvedItems = [];

      for (const item of txData.items) {
        const qty = toNumber(item.qty, 0);
        if (qty <= 0) continue;

        const [prodRows] = await connection.query(
          'SELECT id, name, cost_price, sell_price, stock FROM products WHERE id = ? FOR UPDATE',
          [Number(item.product_id)]
        );
        if (prodRows.length === 0) continue;

        const prod = prodRows[0];
        // Gunakan harga snapshot saat transaksi dibuat jika tersedia, atau harga DB
        const sellPrice = item.sell_price_snapshot !== undefined ? toNumber(item.sell_price_snapshot) : toNumber(prod.sell_price);
        const costPrice = item.cost_price_snapshot !== undefined ? toNumber(item.cost_price_snapshot) : toNumber(prod.cost_price);
        const itemSub = sellPrice * qty;
        subtotal += itemSub;

        resolvedItems.push({
          product_id: prod.id,
          product_name: prod.name,
          qty,
          cost_price_snapshot: costPrice,
          sell_price_snapshot: sellPrice,
          subtotal: itemSub,
          current_stock: toNumber(prod.stock),
        });
      }

      if (resolvedItems.length === 0) {
        await connection.rollback();
        results.push({ client_uuid: txData.client_uuid, status: 'error', message: 'Tidak ada item produk yang valid.' });
        continue;
      }

      const discount = Math.max(0, toNumber(txData.discount, 0));
      const total = Math.max(0, subtotal - discount);
      const paymentMethod = ['cash', 'non_cash', 'kasbon'].includes(txData.payment_method)
        ? txData.payment_method
        : 'cash';
      const paid = paymentMethod === 'kasbon' ? 0 : Math.max(total, toNumber(txData.amount_paid, total));
      const changeAmount = paymentMethod === 'cash' ? Math.max(0, paid - total) : 0;
      const invoiceNumber = txData.invoice_number || generateInvoiceNumber('pos');
      const kasbonStatus = paymentMethod === 'kasbon' ? 'unpaid' : null;
      const accountId = paymentMethod === 'kasbon' ? null : txData.payment_account_id ? Number(txData.payment_account_id) : null;
      const createdAt = txData.created_at ? new Date(txData.created_at) : new Date();

      const [txRes] = await connection.query(
        `INSERT INTO transactions (
          client_uuid, invoice_number, source, user_id, customer_name, customer_phone,
          fulfillment_type, payment_method, payment_account_id, subtotal, discount, delivery_fee, total,
          amount_paid, change_amount, status, kasbon_status, paid_kasbon_amount, notes, created_at
        ) VALUES (?, ?, 'pos', ?, ?, ?, 'walkin', ?, ?, ?, ?, 0, ?, ?, ?, 'completed', ?, 0, ?, ?)`,
        [
          txData.client_uuid,
          invoiceNumber,
          req.user.id,
          txData.customer_name || null,
          txData.customer_phone || null,
          paymentMethod,
          accountId,
          subtotal,
          discount,
          total,
          paid,
          changeAmount,
          kasbonStatus,
          txData.notes ? `${txData.notes} (Offline Sync)` : 'Transaksi Offline Sync',
          createdAt,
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
          [ri.product_id, -ri.qty, stockAfter, `Offline Sync POS ${invoiceNumber}`, req.user.id]
        );
      }

      if (paymentMethod !== 'kasbon' && accountId) {
        await connection.query('UPDATE payment_accounts SET balance = balance + ? WHERE id = ?', [total, accountId]);
        await connection.query(
          `INSERT INTO cash_flows (payment_account_id, type, category, amount, description, reference_id)
           VALUES (?, 'in', 'sales', ?, ?, ?)`,
          [accountId, total, `Penjualan POS Offline ${invoiceNumber}`, invoiceNumber]
        );
      }

      await connection.commit();
      results.push({ client_uuid: txData.client_uuid, status: 'synced', invoice_number: invoiceNumber });
    } catch (err) {
      await connection.rollback();
      console.error('Sync tx error:', err);
      results.push({ client_uuid: txData.client_uuid, status: 'error', message: err.message });
    } finally {
      connection.release();
    }
  }

  res.json({ results });
});

module.exports = router;
