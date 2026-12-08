const express = require('express');
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { upload, uploadDir } = require('../middleware/upload');
const { toNumber } = require('../utils/helpers');

const router = express.Router();

function formatSettingsRow(s) {
  return {
    ...s,
    frontstore_enabled: Boolean(s.frontstore_enabled),
    is_open: Boolean(s.is_open),
    delivery_fee: toNumber(s.delivery_fee),
    receipt_paper_size: s.receipt_paper_size || '58mm',
    receipt_header: s.receipt_header || '',
    receipt_footer: s.receipt_footer || 'Terima kasih telah berbelanja!',
    receipt_show_logo: s.receipt_show_logo === undefined ? true : Boolean(s.receipt_show_logo),
    receipt_auto_print: Boolean(s.receipt_auto_print),
    hero_badge: s.hero_badge || 'Belanja Harian Cepat & Terpercaya',
    hero_title: s.hero_title || 'Semua kebutuhan dapur & rumah tangga, siap diambil atau diantar.',
    hero_subtitle:
      s.hero_subtitle ||
      `Pesan langsung dari katalog ${s.store_name || 'Warung'} tanpa antre. Stok selalu terpantau, harga transparan, dan bisa bayar di tempat atau transfer.`,
  };
}

// GET /api/settings/public - Tanpa login (dipakai Frontstore, Login, POS, & Favicon/Logo global)
router.get('/public', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT store_name, store_address, whatsapp_number, frontstore_enabled, is_open, open_hours, delivery_fee,
              logo_url, favicon_url, receipt_paper_size, receipt_header, receipt_footer, receipt_show_logo, receipt_auto_print,
              hero_badge, hero_title, hero_subtitle
       FROM settings WHERE id = 1`
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Pengaturan toko belum tersedia.' });
    }
    const settings = formatSettingsRow(rows[0]);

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
    res.json({ settings: formatSettingsRow(rows[0]) });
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
      receipt_paper_size,
      receipt_header,
      receipt_footer,
      receipt_show_logo,
      receipt_auto_print,
      hero_badge,
      hero_title,
      hero_subtitle,
    } = req.body;

    if (!store_name || String(store_name).trim() === '') {
      return res.status(400).json({ message: 'Nama warung wajib diisi.' });
    }

    const paperSize = receipt_paper_size === '80mm' ? '80mm' : '58mm';

    await pool.query(
      `UPDATE settings SET
        store_name = ?,
        store_address = ?,
        whatsapp_number = ?,
        frontstore_enabled = ?,
        is_open = ?,
        open_hours = ?,
        delivery_fee = ?,
        receipt_paper_size = ?,
        receipt_header = ?,
        receipt_footer = ?,
        receipt_show_logo = ?,
        receipt_auto_print = ?,
        hero_badge = ?,
        hero_title = ?,
        hero_subtitle = ?
       WHERE id = 1`,
      [
        String(store_name).trim(),
        store_address || '',
        String(whatsapp_number || '').replace(/[^0-9]/g, ''),
        Boolean(frontstore_enabled),
        Boolean(is_open),
        open_hours || '07:00 - 21:00 WIB',
        Math.max(0, toNumber(delivery_fee, 0)),
        paperSize,
        receipt_header || '',
        receipt_footer || 'Terima kasih telah berbelanja!',
        receipt_show_logo === undefined ? true : Boolean(receipt_show_logo),
        Boolean(receipt_auto_print),
        hero_badge || 'Belanja Harian Cepat & Terpercaya',
        hero_title || 'Semua kebutuhan dapur & rumah tangga, siap diambil atau diantar.',
        hero_subtitle || '',
      ]
    );

    const [updated] = await pool.query('SELECT * FROM settings WHERE id = 1');
    res.json({
      message: 'Pengaturan toko & nota berhasil disimpan.',
      settings: formatSettingsRow(updated[0]),
    });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ message: 'Gagal menyimpan pengaturan toko.' });
  }
});

// POST /api/settings/branding - Upload Logo & Favicon (Admin only)
router.post(
  '/branding',
  authenticateToken,
  requireRole('admin'),
  upload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'favicon', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const [rows] = await pool.query('SELECT logo_url, favicon_url FROM settings WHERE id = 1');
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Pengaturan tidak ditemukan.' });
      }
      const current = rows[0];
      let logoUrl = current.logo_url;
      let faviconUrl = current.favicon_url;

      if (req.files?.logo?.[0]) {
        if (current.logo_url && current.logo_url.startsWith('/uploads/')) {
          const oldPath = path.join(uploadDir, path.basename(current.logo_url));
          if (fs.existsSync(oldPath)) fs.unlink(oldPath, () => {});
        }
        logoUrl = `/uploads/${req.files.logo[0].filename}`;
      }

      if (req.files?.favicon?.[0]) {
        if (current.favicon_url && current.favicon_url.startsWith('/uploads/')) {
          const oldPath = path.join(uploadDir, path.basename(current.favicon_url));
          if (fs.existsSync(oldPath)) fs.unlink(oldPath, () => {});
        }
        faviconUrl = `/uploads/${req.files.favicon[0].filename}`;
      }

      await pool.query('UPDATE settings SET logo_url = ?, favicon_url = ? WHERE id = 1', [logoUrl, faviconUrl]);
      const [updated] = await pool.query('SELECT * FROM settings WHERE id = 1');

      res.json({
        message: 'Logo & Favicon berhasil diperbarui.',
        settings: formatSettingsRow(updated[0]),
      });
    } catch (err) {
      console.error('Upload branding error:', err);
      res.status(500).json({ message: err.message || 'Gagal mengunggah logo/favicon.' });
    }
  }
);

module.exports = router;
