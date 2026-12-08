const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'warungku-dev-secret-key-ubah-di-production';

/**
 * Middleware untuk memverifikasi token JWT pada header Authorization: Bearer <token>.
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Sesi login tidak ditemukan. Silakan masuk terlebih dahulu.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Sesi login telah berakhir atau tidak valid. Silakan masuk ulang.' });
  }
}

/**
 * Middleware pembatasan peran (role) user.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Anda tidak memiliki izin untuk mengakses fitur ini.' });
    }
    next();
  };
}

module.exports = { authenticateToken, requireRole, JWT_SECRET };
