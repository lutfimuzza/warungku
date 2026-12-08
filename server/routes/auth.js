const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { authenticateToken, requireRole, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Username dan password wajib diisi.' });
    }

    const [rows] = await pool.query('SELECT * FROM users WHERE username = ? LIMIT 1', [String(username).trim()]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Username atau password salah.' });
    }

    const user = rows[0];
    const match = await bcrypt.compare(String(password), user.password_hash);
    if (!match) {
      return res.status(401).json({ message: 'Username atau password salah.' });
    }

    const token = jwt.sign(
      { id: user.id, name: user.name, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Terjadi kesalahan saat proses login.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name, username, role, created_at FROM users WHERE id = ?', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }
    res.json({ user: rows[0] });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat profil pengguna.' });
  }
});

// GET /api/auth/users (Admin only)
router.get('/users', authenticateToken, requireRole('admin'), async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name, username, role, created_at FROM users ORDER BY id ASC');
    res.json({ users: rows });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat daftar pengguna.' });
  }
});

// POST /api/auth/users (Admin only)
router.post('/users', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { name, username, password, role } = req.body;
    if (!name || !username || !password || !['admin', 'kasir'].includes(role)) {
      return res.status(400).json({ message: 'Nama, username, password, dan role (admin/kasir) wajib diisi.' });
    }
    const cleanUsername = String(username).trim().toLowerCase();
    const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [cleanUsername]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Username sudah digunakan.' });
    }
    const hash = await bcrypt.hash(String(password), 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)',
      [String(name).trim(), cleanUsername, hash, role]
    );
    res.status(201).json({
      id: result.insertId,
      name: String(name).trim(),
      username: cleanUsername,
      role,
    });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menambah pengguna baru.' });
  }
});

// DELETE /api/auth/users/:id (Admin only)
router.delete('/users/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) {
      return res.status(400).json({ message: 'Anda tidak dapat menghapus akun Anda sendiri.' });
    }
    await pool.query('DELETE FROM users WHERE id = ?', [targetId]);
    res.json({ message: 'Pengguna berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menghapus pengguna.' });
  }
});

module.exports = router;
