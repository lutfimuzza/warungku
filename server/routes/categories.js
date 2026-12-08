const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { slugify } = require('../utils/helpers');

const router = express.Router();

// GET /api/categories (Public)
router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categories ORDER BY name ASC');
    res.json({ categories: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat kategori.' });
  }
});

// POST /api/categories (Admin)
router.post('/', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Nama kategori wajib diisi.' });
    }
    const cleanName = String(name).trim();
    const slug = slugify(cleanName);
    const [existing] = await pool.query('SELECT id FROM categories WHERE slug = ?', [slug]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Kategori sudah ada.' });
    }
    const [result] = await pool.query('INSERT INTO categories (name, slug) VALUES (?, ?)', [cleanName, slug]);
    res.status(201).json({ id: result.insertId, name: cleanName, slug });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menambah kategori.' });
  }
});

// DELETE /api/categories/:id (Admin)
router.delete('/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    await pool.query('DELETE FROM categories WHERE id = ?', [Number(req.params.id)]);
    res.json({ message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menghapus kategori.' });
  }
});

module.exports = router;
