const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { toNumber } = require('../utils/helpers');

const router = express.Router();

// GET /api/reports/dashboard (Admin)
router.get('/dashboard', authenticateToken, requireRole('admin'), async (_req, res) => {
  try {
    const [todaySales] = await pool.query(
      `SELECT COALESCE(SUM(total), 0) AS revenue, COUNT(*) AS tx_count
       FROM transactions
       WHERE status = 'completed' AND DATE(created_at) = CURDATE()`
    );

    const [todayHpp] = await pool.query(
      `SELECT COALESCE(SUM(ti.cost_price_snapshot * ti.qty), 0) AS total_hpp
       FROM transaction_items ti
       JOIN transactions t ON ti.transaction_id = t.id
       WHERE t.status = 'completed' AND DATE(t.created_at) = CURDATE()`
    );

    const [todayOps] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS operational_cost
       FROM cash_flows
       WHERE type = 'out' AND category = 'operational' AND DATE(created_at) = CURDATE()`
    );

    const [pendingOnline] = await pool.query(
      "SELECT COUNT(*) AS cnt FROM transactions WHERE source = 'online' AND status IN ('pending', 'processing')"
    );

    const [lowStock] = await pool.query(
      `SELECT id, name, unit, stock, min_stock
       FROM products
       WHERE is_active = TRUE AND stock <= min_stock
       ORDER BY stock ASC
       LIMIT 20`
    );

    const [nearExpiry] = await pool.query(
      `SELECT id, name, unit, stock, expiry_date
       FROM products
       WHERE is_active = TRUE AND expiry_date IS NOT NULL AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
       ORDER BY expiry_date ASC
       LIMIT 20`
    );

    const [chartRows] = await pool.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
              COALESCE(SUM(total), 0) AS revenue,
              COUNT(*) AS tx_count
       FROM transactions
       WHERE status = 'completed' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
       ORDER BY day ASC`
    );

    const [recentTx] = await pool.query(
      `SELECT id, invoice_number, source, customer_name, payment_method, total, status, created_at
       FROM transactions
       ORDER BY created_at DESC
       LIMIT 6`
    );

    const [kasbonOpen] = await pool.query(
      `SELECT COALESCE(SUM(total - paid_kasbon_amount), 0) AS total_receivable, COUNT(*) AS cnt
       FROM transactions
       WHERE payment_method = 'kasbon' AND status = 'completed' AND kasbon_status IN ('unpaid', 'partial')`
    );

    // Lengkapi array 7 hari terakhir meskipun hari tertentu omsetnya 0
    const chartMap = Object.fromEntries(chartRows.map((r) => [r.day, r]));
    const chart7d = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      chart7d.push({
        day: key,
        label: d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }),
        revenue: toNumber(chartMap[key]?.revenue || 0),
        tx_count: Number(chartMap[key]?.tx_count || 0),
      });
    }

    const revenue = toNumber(todaySales[0].revenue);
    const hpp = toNumber(todayHpp[0].total_hpp);
    const ops = toNumber(todayOps[0].operational_cost);
    const netProfit = revenue - hpp - ops;

    res.json({
      today: {
        revenue,
        tx_count: Number(todaySales[0].tx_count),
        hpp,
        operational_cost: ops,
        net_profit: netProfit,
      },
      pending_online_count: Number(pendingOnline[0].cnt),
      kasbon_open: {
        total_receivable: toNumber(kasbonOpen[0].total_receivable),
        count: Number(kasbonOpen[0].cnt),
      },
      low_stock: lowStock,
      near_expiry: nearExpiry,
      chart_7d: chart7d,
      recent_transactions: recentTx.map((t) => ({ ...t, total: toNumber(t.total) })),
    });
  } catch (err) {
    console.error('Dashboard report error:', err);
    res.status(500).json({ message: 'Gagal memuat ringkasan dashboard.' });
  }
});

// GET /api/reports/profit-loss?start=YYYY-MM-DD&end=YYYY-MM-DD (Admin)
router.get('/profit-loss', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const start = req.query.start || new Date(new Date().setDate(1)).toISOString().slice(0, 10);
    const end = req.query.end || new Date().toISOString().slice(0, 10);

    const [salesSummary] = await pool.query(
      `SELECT COALESCE(SUM(total), 0) AS gross_revenue,
              COALESCE(SUM(discount), 0) AS total_discount,
              COUNT(*) AS tx_count
       FROM transactions
       WHERE status = 'completed' AND DATE(created_at) BETWEEN ? AND ?`,
      [start, end]
    );

    const [hppSummary] = await pool.query(
      `SELECT COALESCE(SUM(ti.cost_price_snapshot * ti.qty), 0) AS total_hpp
       FROM transaction_items ti
       JOIN transactions t ON ti.transaction_id = t.id
       WHERE t.status = 'completed' AND DATE(t.created_at) BETWEEN ? AND ?`,
      [start, end]
    );

    const [opsSummary] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS operational_cost
       FROM cash_flows
       WHERE type = 'out' AND category = 'operational' AND DATE(created_at) BETWEEN ? AND ?`,
      [start, end]
    );

    const [methodBreakdown] = await pool.query(
      `SELECT t.payment_method,
              COALESCE(pa.name, 'Kasbon / Piutang') AS account_name,
              COUNT(*) AS tx_count,
              COALESCE(SUM(t.total), 0) AS total_amount
       FROM transactions t
       LEFT JOIN payment_accounts pa ON t.payment_account_id = pa.id
       WHERE t.status = 'completed' AND DATE(t.created_at) BETWEEN ? AND ?
       GROUP BY t.payment_method, pa.name
       ORDER BY total_amount DESC`,
      [start, end]
    );

    const grossRevenue = toNumber(salesSummary[0].gross_revenue);
    const totalHpp = toNumber(hppSummary[0].total_hpp);
    const grossProfit = grossRevenue - totalHpp;
    const operationalCost = toNumber(opsSummary[0].operational_cost);
    const netProfit = grossProfit - operationalCost;

    res.json({
      period: { start, end },
      summary: {
        tx_count: Number(salesSummary[0].tx_count),
        gross_revenue: grossRevenue,
        total_discount: toNumber(salesSummary[0].total_discount),
        total_hpp: totalHpp,
        gross_profit: grossProfit,
        operational_cost: operationalCost,
        net_profit: netProfit,
      },
      breakdown: methodBreakdown.map((b) => ({
        ...b,
        total_amount: toNumber(b.total_amount),
      })),
    });
  } catch (err) {
    console.error('Profit loss report error:', err);
    res.status(500).json({ message: 'Gagal memuat laporan omset & laba rugi.' });
  }
});

// GET /api/reports/stock?start=YYYY-MM-DD&end=YYYY-MM-DD (Admin)
router.get('/stock', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const start = req.query.start || new Date(new Date().setDate(1)).toISOString().slice(0, 10);
    const end = req.query.end || new Date().toISOString().slice(0, 10);

    const [movements] = await pool.query(
      `SELECT sm.*, p.name AS product_name, p.unit, u.name AS user_name
       FROM stock_movements sm
       JOIN products p ON sm.product_id = p.id
       LEFT JOIN users u ON sm.user_id = u.id
       WHERE DATE(sm.created_at) BETWEEN ? AND ?
       ORDER BY sm.created_at DESC
       LIMIT 200`,
      [start, end]
    );

    const [fastMoving] = await pool.query(
      `SELECT p.id, p.name, p.unit, p.stock, COALESCE(SUM(ti.qty), 0) AS qty_sold, COALESCE(SUM(ti.subtotal), 0) AS sales_total
       FROM products p
       LEFT JOIN transaction_items ti ON p.id = ti.product_id
       LEFT JOIN transactions t ON ti.transaction_id = t.id AND t.status = 'completed' AND DATE(t.created_at) BETWEEN ? AND ?
       WHERE p.is_active = TRUE
       GROUP BY p.id, p.name, p.unit, p.stock
       ORDER BY qty_sold DESC
       LIMIT 15`,
      [start, end]
    );

    const [slowMoving] = await pool.query(
      `SELECT p.id, p.name, p.unit, p.stock, COALESCE(SUM(CASE WHEN t.id IS NOT NULL THEN ti.qty ELSE 0 END), 0) AS qty_sold
       FROM products p
       LEFT JOIN transaction_items ti ON p.id = ti.product_id
       LEFT JOIN transactions t ON ti.transaction_id = t.id AND t.status = 'completed' AND DATE(t.created_at) BETWEEN ? AND ?
       WHERE p.is_active = TRUE
       GROUP BY p.id, p.name, p.unit, p.stock
       ORDER BY qty_sold ASC, p.stock DESC
       LIMIT 15`,
      [start, end]
    );

    res.json({
      period: { start, end },
      movements,
      fast_moving: fastMoving,
      slow_moving: slowMoving,
    });
  } catch (err) {
    console.error('Stock report error:', err);
    res.status(500).json({ message: 'Gagal memuat laporan stok.' });
  }
});

// GET /api/reports/assets (Admin)
// Kalkulasi: (Nilai Modal Stok di Rak) + (Saldo Kas Tunai) + (Saldo Bank) + (Saldo Non-Bank) + (Piutang Kasbon)
router.get('/assets', authenticateToken, requireRole('admin'), async (_req, res) => {
  try {
    const [invRows] = await pool.query(
      `SELECT COALESCE(SUM(stock * cost_price), 0) AS inventory_cost_value,
              COALESCE(SUM(stock * sell_price), 0) AS inventory_sell_value
       FROM products
       WHERE is_active = TRUE`
    );

    const [accRows] = await pool.query(
      `SELECT type, COALESCE(SUM(balance), 0) AS total_balance
       FROM payment_accounts
       WHERE is_active = TRUE
       GROUP BY type`
    );

    const [kasbonRows] = await pool.query(
      `SELECT COALESCE(SUM(total - paid_kasbon_amount), 0) AS total_receivable
       FROM transactions
       WHERE payment_method = 'kasbon' AND status = 'completed' AND kasbon_status IN ('unpaid', 'partial')`
    );

    const accMap = { cash: 0, bank: 0, non_bank: 0 };
    for (const r of accRows) {
      accMap[r.type] = toNumber(r.total_balance);
    }

    const inventoryCostValue = toNumber(invRows[0].inventory_cost_value);
    const inventorySellValue = toNumber(invRows[0].inventory_sell_value);
    const cashBalance = accMap.cash;
    const bankBalance = accMap.bank;
    const nonBankBalance = accMap.non_bank;
    const kasbonReceivable = toNumber(kasbonRows[0].total_receivable);

    const totalAssets = inventoryCostValue + cashBalance + bankBalance + nonBankBalance + kasbonReceivable;

    res.json({
      inventory_cost_value: inventoryCostValue,
      inventory_sell_value: inventorySellValue,
      cash_balance: cashBalance,
      bank_balance: bankBalance,
      non_bank_balance: nonBankBalance,
      kasbon_receivable: kasbonReceivable,
      total_assets: totalAssets,
    });
  } catch (err) {
    console.error('Assets report error:', err);
    res.status(500).json({ message: 'Gagal menghitung laporan aset warung.' });
  }
});

module.exports = router;
