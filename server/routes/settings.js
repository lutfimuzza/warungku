const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { toNumber } = require('../utils/helpers');

const router = express.Router();

// GET /api/settings/public - Tanpa login (dipakai Frontstore & Login routing)
router.get('/public', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT store_name, store_address, whatsapp_number, frontstore_enabled, is_open, open_hours, delivery_fee FROM settings WHERE id = 1'
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Pengaturan toko belum tersedia.' });
    }
    const s = rows[0];
    const settings = {
      ...s,
      frontstore_enabled: Boolean(s.frontstore_enabled),
      is_open: Boolean(s.is_open),
      delivery_fee: toNumber(s.delivery_fee),
    };

    // Jika frontstore aktif, sertakan juga daftar akun pembayaran aktif (untuk info transfer/QRIS saat checkout)
    let paymentAccounts = [];
    if (settings.frontstore_enabled) {
      const [accRows] = await pool.query(
        'SELECT id, name, type, account_number FROM payment_accounts WHERE is_active = TRUE ORDER BY id ASC'
      );
      paymentAccounts = accRows;
    }

    res.json({ settings, paymentAccounts });
  } catch (err) {
    console.error('Public settings error:', err);
    res.status(500).json({ message: 'Gagal memuat pengaturan toko.' });
  }
});

// GET /api/settings (Admin/Kasir)
router.get('/', authenticateToken, async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM settings WHERE id = 1');
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Pengaturan tidak ditemukan.' });
    }
    const s = rows[0];
    res.json({
      settings: {
        ...s,
        frontstore_enabled: Boolean(s.frontstore_enabled),
        is_open: Boolean(s.is_open),
        delivery_fee: toNumber(s.delivery_fee),
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat pengaturan.' });
  }
});

// PUT /api/settings (Admin only)
router.put('/', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const {
      store_name,
      store_address,
      whatsapp_number,
      frontstore_enabled,
      is_open,
      open_hours,
      delivery_fee,
    } = req.body;

    if (!store_name || String(store_name).trim() === '') {
      return res.status(400).json({ message: 'Nama warung wajib diisi.' });
    }

    await pool.query(
      `UPDATE settings SET
        store_name = ?,
        store_address = ?,
        whatsapp_number = ?,
        frontstore_enabled = ?,
        is_open = ?,
        open_hours = ?,
        delivery_fee = ?
       WHERE id = 1`,
      [
        String(store_name).trim(),
        store_address || '',
        String(whatsapp_number || '').replace(/[^0-9]/g, ''),
        Boolean(frontstore_enabled),
        Boolean(is_open),
        open_hours || '07:00 - 21:00 WIB',
        Math.max(0, toNumber(delivery_fee, 0)),
      ]
    );

    const [updated] = await pool.query('SELECT * FROM settings WHERE id = 1');
    const s = updated[0];
    res.json({
      message: 'Pengaturan toko berhasil disimpan.',
      settings: {
        ...s,
        frontstore_enabled: Boolean(s.frontstore_enabled),
        is_open: Boolean(s.is_open),
        delivery_fee: toNumber(s.delivery_fee),
      },
    });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ message: 'Gagal menyimpan pengaturan toko.' });
  }
});

module.exports = router;
