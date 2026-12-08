require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { initDatabase } = require('./config/db');
const { uploadDir } = require('./middleware/upload');

const authRoutes = require('./routes/auth');
const settingsRoutes = require('./routes/settings');
const categoriesRoutes = require('./routes/categories');
const productsRoutes = require('./routes/products');
const ordersRoutes = require('./routes/orders');
const posRoutes = require('./routes/pos');
const syncRoutes = require('./routes/sync');
const accountsRoutes = require('./routes/accounts');
const reportsRoutes = require('./routes/reports');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Static folder untuk foto produk yang di-upload
app.use('/uploads', express.static(uploadDir));

// Health check endpoint (juga dipakai indikator koneksi POS)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Semua API routes di bawah prefix /api/*
app.use('/api/auth', authRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/pos', posRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/accounts', accountsRoutes);
app.use('/api/reports', reportsRoutes);

// Handler error khusus API & upload multer
app.use('/api', (err, _req, res, _next) => {
  console.error('API Error:', err);
  res.status(err.status || 500).json({ message: err.message || 'Terjadi kesalahan pada server.' });
});

// Sajikan Frontend Build (client/dist) untuk arsitektur Single-Server Unified
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));

  // SPA fallback untuk semua route non-/api dan non-/uploads
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.send('WarungKu API Server berjalan. Jalankan "npm run build" untuk membangun frontend.');
  });
}

async function startServer() {
  try {
    await initDatabase();
    app.listen(PORT, () => {
      console.log(`[WarungKu] Server berjalan di http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[WarungKu] Gagal inisialisasi database / menjalankan server:', err.message);
    process.exit(1);
  }
}

startServer();
