const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { toNumber } = require('../utils/helpers');

const router = express.Router();

// GET /api/accounts (Admin & Kasir)
router.get('/', authenticateToken, async (req, res) => {
  try {
    const includeInactive = req.query.include_inactive === 'true';
    let sql = 'SELECT * FROM payment_accounts';
    if (!includeInactive) {
      sql += ' WHERE is_active = TRUE';
    }
    sql += ' ORDER BY id ASC';
    const [rows] = await pool.query(sql);
    const accounts = rows.map((a) => ({
      ...a,
      balance: toNumber(a.balance),
      is_active: Boolean(a.is_active),
    }));
    res.json({ accounts });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat akun pembayaran.' });
  }
});

// POST /api/accounts (Admin)
router.post('/', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { name, type, account_number, balance } = req.body;
    if (!name || !['cash', 'bank', 'non_bank'].includes(type)) {
      return res.status(400).json({ message: 'Nama dan tipe akun (cash/bank/non_bank) wajib diisi.' });
    }
    const [result] = await pool.query(
      'INSERT INTO payment_accounts (name, type, account_number, balance, is_active) VALUES (?, ?, ?, ?, TRUE)',
      [String(name).trim(), type, account_number ? String(account_number).trim() : null, toNumber(balance, 0)]
    );
    res.status(201).json({ id: result.insertId, message: 'Akun pembayaran berhasil ditambahkan.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menambah akun pembayaran.' });
  }
});

// PUT /api/accounts/:id (Admin)
router.put('/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, type, account_number, is_active } = req.body;
    if (!name || !['cash', 'bank', 'non_bank'].includes(type)) {
      return res.status(400).json({ message: 'Nama dan tipe akun wajib diisi.' });
    }
    await pool.query(
      'UPDATE payment_accounts SET name = ?, type = ?, account_number = ?, is_active = ? WHERE id = ?',
      [String(name).trim(), type, account_number ? String(account_number).trim() : null, Boolean(is_active), id]
    );
    res.json({ message: 'Akun pembayaran berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memperbarui akun pembayaran.' });
  }
});

// GET /api/accounts/cash-flows (Admin)
router.get('/cash-flows', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(20, Number(req.query.limit) || 100));
    const [rows] = await pool.query(
      `SELECT cf.*, pa.name AS account_name, pa.type AS account_type
       FROM cash_flows cf
       JOIN payment_accounts pa ON cf.payment_account_id = pa.id
       ORDER BY cf.created_at DESC
       LIMIT ?`,
      [limit]
    );
    res.json({ cashFlows: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat riwayat arus kas.' });
  }
});

// POST /api/accounts/cash-flows - Catat Kas Masuk / Keluar manual (Admin)
router.post('/cash-flows', authenticateToken, requireRole('admin'), async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { payment_account_id, type, category, amount, description } = req.body;
    const cleanAmount = toNumber(amount, 0);

    if (!payment_account_id || !['in', 'out'].includes(type) || cleanAmount <= 0) {
      return res.status(400).json({ message: 'Akun pembayaran, tipe (in/out), dan nominal (> 0) wajib diisi.' });
    }
    const allowedCats = ['sales', 'kasbon_payment', 'restock', 'operational', 'shift_adjustment'];
    const cleanCat = allowedCats.includes(category) ? category : 'operational';

    await connection.beginTransaction();

    const [accRows] = await connection.query('SELECT id, balance FROM payment_accounts WHERE id = ? FOR UPDATE', [
      Number(payment_account_id),
    ]);
    if (accRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Akun pembayaran tidak ditemukan.' });
    }

    const delta = type === 'in' ? cleanAmount : -cleanAmount;
    await connection.query('UPDATE payment_accounts SET balance = balance + ? WHERE id = ?', [
      delta,
      Number(payment_account_id),
    ]);

    await connection.query(
      `INSERT INTO cash_flows (payment_account_id, type, category, amount, description, reference_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        Number(payment_account_id),
        type,
        cleanCat,
        cleanAmount,
        description ? String(description).trim() : `Catatan kas manual (${cleanCat})`,
        `MANUAL-${req.user.id}`,
      ]
    );

    await connection.commit();
    res.status(201).json({ message: 'Catatan arus kas berhasil disimpan.' });
  } catch (err) {
    await connection.rollback();
    console.error('Create cash flow error:', err);
    res.status(500).json({ message: 'Gagal menyimpan catatan arus kas.' });
  } finally {
    connection.release();
  }
});

// GET /api/accounts/kasbon - Daftar piutang kasbon pelanggan
router.get('/kasbon', authenticateToken, async (req, res) => {
  try {
    const status = req.query.status || 'open'; // open (unpaid+partial) | paid | all
    let sql = `
      SELECT t.id, t.invoice_number, t.customer_name, t.customer_phone, t.total,
             t.paid_kasbon_amount, t.kasbon_status, t.notes, t.created_at
      FROM transactions t
      WHERE t.payment_method = 'kasbon' AND t.status = 'completed'
    `;
    if (status === 'open') {
      sql += " AND t.kasbon_status IN ('unpaid', 'partial')";
    } else if (status === 'paid') {
      sql += " AND t.kasbon_status = 'paid'";
    }
    sql += ' ORDER BY t.created_at DESC';

    const [rows] = await pool.query(sql);
    const kasbons = rows.map((k) => ({
      ...k,
      total: toNumber(k.total),
      paid_kasbon_amount: toNumber(k.paid_kasbon_amount),
      remaining: Math.max(0, toNumber(k.total) - toNumber(k.paid_kasbon_amount)),
    }));
    res.json({ kasbons });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat daftar kasbon.' });
  }
});

// POST /api/accounts/kasbon/:id/pay - Bayar / Cicil Kasbon
router.post('/kasbon/:id/pay', authenticateToken, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const txId = Number(req.params.id);
    const { payment_account_id, amount, notes } = req.body;
    const payAmount = toNumber(amount, 0);

    if (!payment_account_id || payAmount <= 0) {
      return res.status(400).json({ message: 'Pilih akun penerima dan masukkan nominal pembayaran (> 0).' });
    }

    await connection.beginTransaction();

    const [txRows] = await connection.query(
      "SELECT * FROM transactions WHERE id = ? AND payment_method = 'kasbon' FOR UPDATE",
      [txId]
    );
    if (txRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Data kasbon tidak ditemukan.' });
    }
    const tx = txRows[0];
    const total = toNumber(tx.total);
    const alreadyPaid = toNumber(tx.paid_kasbon_amount);
    const remaining = Math.max(0, total - alreadyPaid);

    if (remaining <= 0 || tx.kasbon_status === 'paid') {
      await connection.rollback();
      return res.status(400).json({ message: 'Kasbon ini sudah lunas.' });
    }

    const effectivePay = Math.min(remaining, payAmount);
    const newPaid = alreadyPaid + effectivePay;
    const newStatus = newPaid >= total ? 'paid' : 'partial';

    await connection.query(
      'INSERT INTO kasbon_payments (transaction_id, payment_account_id, amount, notes) VALUES (?, ?, ?, ?)',
      [txId, Number(payment_account_id), effectivePay, notes || null]
    );

    await connection.query(
      'UPDATE transactions SET paid_kasbon_amount = ?, kasbon_status = ? WHERE id = ?',
      [newPaid, newStatus, txId]
    );

    await connection.query('UPDATE payment_accounts SET balance = balance + ? WHERE id = ?', [
      effectivePay,
      Number(payment_account_id),
    ]);

    await connection.query(
      `INSERT INTO cash_flows (payment_account_id, type, category, amount, description, reference_id)
       VALUES (?, 'in', 'kasbon_payment', ?, ?, ?)`,
      [
        Number(payment_account_id),
        effectivePay,
        `Cicilan/Pelunasan Kasbon ${tx.invoice_number} (${tx.customer_name || 'Pelanggan'})`,
        tx.invoice_number,
      ]
    );

    await connection.commit();
    res.json({
      message: newStatus === 'paid' ? 'Kasbon berhasil dilunasi!' : 'Cicilan kasbon berhasil dicatat.',
      paid_kasbon_amount: newPaid,
      kasbon_status: newStatus,
      remaining: Math.max(0, total - newPaid),
    });
  } catch (err) {
    await connection.rollback();
    console.error('Pay kasbon error:', err);
    res.status(500).json({ message: 'Gagal memproses pembayaran kasbon.' });
  } finally {
    connection.release();
  }
});

module.exports = router;
