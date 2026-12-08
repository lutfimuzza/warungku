const crypto = require('crypto');

/**
 * Membuat nomor invoice unik dengan prefix POS atau ONL.
 */
function generateInvoiceNumber(source = 'pos') {
  const prefix = source === 'online' ? 'ONL' : 'POS';
  const now = new Date();
  const datePart = [
    now.getFullYear().toString().slice(-2),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  const timePart = String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
  return `${prefix}-${datePart}-${timePart}-${randomPart}`;
}

/**
 * Membuat slug URL-friendly dari nama kategori.
 */
function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * Memastikan nilai angka valid dan tidak NaN.
 */
function toNumber(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = { generateInvoiceNumber, slugify, toNumber };
