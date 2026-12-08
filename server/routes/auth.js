const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { authenticateToken, requireRole, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

const ALL_PERMISSIONS = ['pos', 'dashboard', 'orders', 'inventory', 'finance', 'reports', 'settings'];
const DEFAULT_KASIR_PERMISSIONS = ['pos', 'orders'];

function resolvePermissions(role, rawPermissions) {
  if (role === 'admin') return ALL_PERMISSIONS;
  if (!rawPermissions) return DEFAULT_KASIR_PERMISSIONS;
  try {
    const parsed = typeof rawPermissions === 'string' ? JSON.parse(rawPermissions) : rawPermissions;
    if (Array.isArray(parsed)) {
      return parsed.filter((p) => ALL_PERMISSIONS.includes(p));
    }
  } catch {
    // ignore invalid json
  }
  return DEFAULT_KASIR_PERMISSIONS;
}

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

    const permissions = resolvePermissions(user.role, user.permissions);
    const token = jwt.sign(
      { id: user.id, name: user.name, username: user.username, role: user.role, permissions },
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
        permissions,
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
    const [rows] = await pool.query('SELECT id, name, username, role, permissions, created_at FROM users WHERE id = ?', [
      req.user.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }
    const u = rows[0];
    res.json({
      user: {
        ...u,
        permissions: resolvePermissions(u.role, u.permissions),
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat profil pengguna.' });
  }
});

// GET /api/auth/users (Admin only)
router.get('/users', authenticateToken, requireRole('admin'), async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name, username, role, permissions, created_at FROM users ORDER BY id ASC');
    const users = rows.map((u) => ({
      ...u,
      permissions: resolvePermissions(u.role, u.permissions),
    }));
    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memuat daftar pengguna.' });
  }
});

// POST /api/auth/users (Admin only)
router.post('/users', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { name, username, password, role, permissions } = req.body;
    if (!name || !username || !password || !['admin', 'kasir'].includes(role)) {
      return res.status(400).json({ message: 'Nama, username, password, dan role (admin/kasir) wajib diisi.' });
    }
    const cleanUsername = String(username).trim().toLowerCase();
    const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [cleanUsername]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Username sudah digunakan.' });
    }
    const hash = await bcrypt.hash(String(password), 10);
    const resolvedPerms = resolvePermissions(role, permissions);

    const [result] = await pool.query(
      'INSERT INTO users (name, username, password_hash, role, permissions) VALUES (?, ?, ?, ?, ?)',
      [String(name).trim(), cleanUsername, hash, role, JSON.stringify(resolvedPerms)]
    );
    res.status(201).json({
      id: result.insertId,
      name: String(name).trim(),
      username: cleanUsername,
      role,
      permissions: resolvedPerms,
    });
  } catch (err) {
    res.status(500).json({ message: 'Gagal menambah pengguna baru.' });
  }
});

// PUT /api/auth/users/:id - Update role & hak akses menu (Admin only)
router.put('/users/:id', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const { role, permissions } = req.body;
    if (!['admin', 'kasir'].includes(role)) {
      return res.status(400).json({ message: 'Role tidak valid.' });
    }
    if (targetId === req.user.id && role !== 'admin') {
      return res.status(400).json({ message: 'Anda tidak dapat menurunkan role akun Anda sendiri.' });
    }
    const resolvedPerms = resolvePermissions(role, permissions);
    await pool.query('UPDATE users SET role = ?, permissions = ? WHERE id = ?', [
      role,
      JSON.stringify(resolvedPerms),
      targetId,
    ]);
    res.json({ message: 'Hak akses pengguna berhasil diperbarui.', role, permissions: resolvedPerms });
  } catch (err) {
    res.status(500).json({ message: 'Gagal memperbarui hak akses pengguna.' });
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
