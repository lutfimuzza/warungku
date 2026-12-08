import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Wallet,
  BarChart3,
  Settings as SettingsIcon,
  LogOut,
  MonitorSmartphone,
  Plus,
  Edit3,
  RefreshCw,
  AlertTriangle,
  CalendarClock,
  Download,
  Printer,
  Check,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  Trash2,
  Store,
  TrendingUp,
  Search,
  BookOpen,
  Receipt,
} from 'lucide-react';
import { apiFetch, clearAuthSession, getAuthUser } from '../utils/api';
import { formatRupiah, formatDateTime, formatDateOnly, formatQty, exportToCsv } from '../utils/format';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', desc: 'Ringkasan performa warung hari ini & grafik 7 hari', icon: LayoutDashboard },
  { id: 'orders', label: 'Pesanan Online', desc: 'Kelola pesanan masuk dari Frontstore', icon: ShoppingBag },
  { id: 'inventory', label: 'Inventori & Produk', desc: 'Katalog barang, harga modal/jual, & stock opname', icon: Package },
  { id: 'finance', label: 'Keuangan & Kasbon', desc: 'Saldo akun pembayaran, arus kas, & piutang pelanggan', icon: Wallet },
  { id: 'reports', label: 'Laporan', desc: 'Analisis laba rugi, mutasi stok, aset, & shift kasir', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', desc: 'Profil warung, toggle Frontstore, & akun kasir', icon: SettingsIcon },
];

const VALID_TAB_IDS = new Set(TABS.map((t) => t.id));

export default function Admin({ onSettingsUpdated }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = getAuthUser();

  const tabFromUrl = searchParams.get('tab');
  const activeTab = VALID_TAB_IDS.has(tabFromUrl) ? tabFromUrl : 'dashboard';

  const setActiveTab = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const [toast, setToast] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Dashboard
  const [dashboard, setDashboard] = useState(null);

  // Orders
  const [orders, setOrders] = useState([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  // Inventory
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [invSearch, setInvSearch] = useState('');
  const [invCategory, setInvCategory] = useState('all');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState({
    name: '',
    category_id: '',
    sku_barcode: '',
    unit: 'pcs',
    cost_price: '',
    sell_price: '',
    stock: '',
    min_stock: '5',
    expiry_date: '',
    is_active: true,
    imageFile: null,
  });
  const [newCategoryName, setNewCategoryName] = useState('');

  const [adjustModalProduct, setAdjustModalProduct] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    type: 'in',
    qty_change: '',
    new_stock: '',
    notes: '',
    payment_account_id: '',
    restock_cost: '',
  });

  // Finance & Kasbon
  const [accounts, setAccounts] = useState([]);
  const [cashFlows, setCashFlows] = useState([]);
  const [kasbons, setKasbons] = useState([]);
  const [kasbonFilter, setKasbonFilter] = useState('open');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountForm, setAccountForm] = useState({ name: '', type: 'bank', account_number: '', balance: '0' });
  const [cashFlowForm, setCashFlowForm] = useState({
    payment_account_id: '',
    type: 'out',
    category: 'operational',
    amount: '',
    description: '',
  });
  const [payKasbonTarget, setPayKasbonTarget] = useState(null);
  const [payKasbonForm, setPayKasbonForm] = useState({ payment_account_id: '', amount: '', notes: '' });

  // Reports
  const todayStr = new Date().toISOString().slice(0, 10);
  const firstDayStr = new Date(new Date().setDate(1)).toISOString().slice(0, 10);
  const [reportStart, setReportStart] = useState(firstDayStr);
  const [reportEnd, setReportEnd] = useState(todayStr);
  const [reportSubTab, setReportSubTab] = useState('profit');
  const [profitReport, setProfitReport] = useState(null);
  const [stockReport, setStockReport] = useState(null);
  const [assetsReport, setAssetsReport] = useState(null);
  const [shiftsReport, setShiftsReport] = useState([]);

  // Settings
  const [storeSettings, setStoreSettings] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [newUserForm, setNewUserForm] = useState({ name: '', username: '', password: '', role: 'kasir' });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch('/api/reports/dashboard');
      setDashboard(res);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/orders?status=${orderStatusFilter}`);
      setOrders(res.orders || []);
    } catch (err) {
      console.error(err);
    }
  }, [orderStatusFilter]);

  const loadInventory = useCallback(async () => {
    try {
      const [pRes, cRes, aRes] = await Promise.all([
        apiFetch('/api/products?include_inactive=true'),
        apiFetch('/api/categories'),
        apiFetch('/api/accounts'),
      ]);
      setProducts(pRes.products || []);
      setCategories(cRes.categories || []);
      setAccounts(aRes.accounts || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadFinance = useCallback(async () => {
    try {
      const [aRes, cfRes, kRes] = await Promise.all([
        apiFetch('/api/accounts?include_inactive=true'),
        apiFetch('/api/accounts/cash-flows'),
        apiFetch(`/api/accounts/kasbon?status=${kasbonFilter}`),
      ]);
      const accs = aRes.accounts || [];
      setAccounts(accs);
      setCashFlows(cfRes.cashFlows || []);
      setKasbons(kRes.kasbons || []);
      if (accs.length > 0 && !cashFlowForm.payment_account_id) {
        setCashFlowForm((prev) => ({ ...prev, payment_account_id: String(accs[0].id) }));
      }
    } catch (err) {
      console.error(err);
    }
  }, [kasbonFilter, cashFlowForm.payment_account_id]);

  const loadReports = useCallback(async () => {
    try {
      const [pRes, sRes, aRes, shRes] = await Promise.all([
        apiFetch(`/api/reports/profit-loss?start=${reportStart}&end=${reportEnd}`),
        apiFetch(`/api/reports/stock?start=${reportStart}&end=${reportEnd}`),
        apiFetch('/api/reports/assets'),
        apiFetch('/api/pos/shifts'),
      ]);
      setProfitReport(pRes);
      setStockReport(sRes);
      setAssetsReport(aRes);
      setShiftsReport(shRes.shifts || []);
    } catch (err) {
      console.error(err);
    }
  }, [reportStart, reportEnd]);

  const loadSettingsAndUsers = useCallback(async () => {
    try {
      const [sRes, uRes] = await Promise.all([apiFetch('/api/settings'), apiFetch('/api/auth/users')]);
      setStoreSettings(sRes.settings);
      setUsersList(uRes.users || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshActiveTab = useCallback(async () => {
    setRefreshing(true);
    try {
      if (activeTab === 'dashboard') await loadDashboard();
      if (activeTab === 'orders') await loadOrders();
      if (activeTab === 'inventory') await loadInventory();
      if (activeTab === 'finance') await loadFinance();
      if (activeTab === 'reports') await loadReports();
      if (activeTab === 'settings') await loadSettingsAndUsers();
    } finally {
      setRefreshing(false);
    }
  }, [activeTab, loadDashboard, loadOrders, loadInventory, loadFinance, loadReports, loadSettingsAndUsers]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (activeTab === 'dashboard') loadDashboard();
    if (activeTab === 'orders') loadOrders();
    if (activeTab === 'inventory') loadInventory();
    if (activeTab === 'finance') loadFinance();
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'settings') loadSettingsAndUsers();
  }, [activeTab, loadDashboard, loadOrders, loadInventory, loadFinance, loadReports, loadSettingsAndUsers]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = invCategory === 'all' || String(p.category_id) === String(invCategory);
      const matchQ =
        !q || p.name.toLowerCase().includes(q) || (p.sku_barcode && p.sku_barcode.toLowerCase().includes(q));
      return matchCat && matchQ;
    });
  }, [products, invSearch, invCategory]);

  const totalAllAccountsBalance = useMemo(
    () => accounts.reduce((acc, a) => acc + Number(a.balance || 0), 0),
    [accounts]
  );

  const handleUpdateOrderStatus = async (orderId, nextStatus) => {
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(`Status pesanan diubah menjadi ${nextStatus}.`);
      loadOrders();
      loadDashboard();
    } catch (err) {
      alert(err.message);
    }
  };

  const openProductModal = (prod = null) => {
    if (prod) {
      setEditingProduct(prod);
      setProductForm({
        name: prod.name,
        category_id: prod.category_id ? String(prod.category_id) : '',
        sku_barcode: prod.sku_barcode || '',
        unit: prod.unit || 'pcs',
        cost_price: String(prod.cost_price),
        sell_price: String(prod.sell_price),
        stock: String(prod.stock),
        min_stock: String(prod.min_stock),
        expiry_date: prod.expiry_date ? String(prod.expiry_date).slice(0, 10) : '',
        is_active: Boolean(prod.is_active),
        imageFile: null,
      });
    } else {
      setEditingProduct(null);
      setProductForm({
        name: '',
        category_id: categories[0]?.id ? String(categories[0].id) : '',
        sku_barcode: '',
        unit: 'pcs',
        cost_price: '',
        sell_price: '',
        stock: '0',
        min_stock: '5',
        expiry_date: '',
        is_active: true,
        imageFile: null,
      });
    }
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('name', productForm.name);
      if (productForm.category_id) fd.append('category_id', productForm.category_id);
      fd.append('sku_barcode', productForm.sku_barcode);
      fd.append('unit', productForm.unit);
      fd.append('cost_price', productForm.cost_price || '0');
      fd.append('sell_price', productForm.sell_price || '0');
      if (!editingProduct) fd.append('stock', productForm.stock || '0');
      fd.append('min_stock', productForm.min_stock || '5');
      fd.append('expiry_date', productForm.expiry_date || '');
      fd.append('is_active', String(productForm.is_active));
      if (productForm.imageFile) fd.append('image', productForm.imageFile);

      if (editingProduct) {
        await apiFetch(`/api/products/${editingProduct.id}`, { method: 'PUT', body: fd });
        showToast('Produk berhasil diperbarui.');
      } else {
        await apiFetch('/api/products', { method: 'POST', body: fd });
        showToast('Produk baru berhasil ditambahkan.');
      }
      setProductModalOpen(false);
      loadInventory();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName }),
      });
      setNewCategoryName('');
      showToast('Kategori baru ditambahkan.');
      loadInventory();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    if (!adjustModalProduct) return;
    try {
      await apiFetch(`/api/products/${adjustModalProduct.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify(adjustForm),
      });
      setAdjustModalProduct(null);
      setAdjustForm({ type: 'in', qty_change: '', new_stock: '', notes: '', payment_account_id: '', restock_cost: '' });
      showToast('Stok produk berhasil disesuaikan.');
      loadInventory();
      loadDashboard();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddAccount = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/accounts', { method: 'POST', body: JSON.stringify(accountForm) });
      setAccountModalOpen(false);
      setAccountForm({ name: '', type: 'bank', account_number: '', balance: '0' });
      showToast('Akun pembayaran ditambahkan.');
      loadFinance();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddCashFlow = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/accounts/cash-flows', { method: 'POST', body: JSON.stringify(cashFlowForm) });
      setCashFlowForm((prev) => ({ ...prev, amount: '', description: '' }));
      showToast('Arus kas berhasil dicatat.');
      loadFinance();
    } catch (err) {
      alert(err.message);
    }
  };

  const handlePayKasbon = async (e) => {
    e.preventDefault();
    if (!payKasbonTarget) return;
    try {
      const res = await apiFetch(`/api/accounts/kasbon/${payKasbonTarget.id}/pay`, {
        method: 'POST',
        body: JSON.stringify(payKasbonForm),
      });
      setPayKasbonTarget(null);
      setPayKasbonForm({ payment_account_id: '', amount: '', notes: '' });
      showToast(res.message);
      loadFinance();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(storeSettings),
      });
      setStoreSettings(res.settings);
      if (onSettingsUpdated) onSettingsUpdated(res.settings);
      showToast('Pengaturan toko berhasil disimpan.');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/users', { method: 'POST', body: JSON.stringify(newUserForm) });
      setNewUserForm({ name: '', username: '', password: '', role: 'kasir' });
      showToast('Akun pengguna berhasil dibuat.');
      loadSettingsAndUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm('Yakin ingin menghapus akun pengguna ini?')) return;
    try {
      await apiFetch(`/api/auth/users/${id}`, { method: 'DELETE' });
      showToast('Pengguna dihapus.');
      loadSettingsAndUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleExportReportCsv = () => {
    if (reportSubTab === 'profit' && profitReport) {
      exportToCsv(
        `laporan-laba-rugi-${reportStart}-${reportEnd}.csv`,
        ['Keterangan', 'Nilai (Rp)'],
        [
          ['Periode', `${reportStart} s/d ${reportEnd}`],
          ['Jumlah Transaksi', profitReport.summary.tx_count],
          ['Omset Kotor', profitReport.summary.gross_revenue],
          ['Total HPP / Modal', profitReport.summary.total_hpp],
          ['Laba Kotor', profitReport.summary.gross_profit],
          ['Biaya Operasional', profitReport.summary.operational_cost],
          ['Laba Bersih', profitReport.summary.net_profit],
        ]
      );
    } else if (reportSubTab === 'stock' && stockReport) {
      exportToCsv(
        `laporan-mutasi-stok-${reportStart}-${reportEnd}.csv`,
        ['Tanggal', 'Produk', 'Tipe', 'Perubahan', 'Stok Akhir', 'Catatan'],
        stockReport.movements.map((m) => [
          formatDateTime(m.created_at),
          m.product_name,
          m.type,
          m.qty_change,
          m.stock_after,
          m.notes || '',
        ])
      );
    } else if (reportSubTab === 'assets' && assetsReport) {
      exportToCsv(
        `laporan-aset-warung-${todayStr}.csv`,
        ['Komponen Aset', 'Nilai (Rp)'],
        [
          ['Nilai Modal Stok di Rak', assetsReport.inventory_cost_value],
          ['Saldo Kas Tunai', assetsReport.cash_balance],
          ['Saldo Bank', assetsReport.bank_balance],
          ['Saldo Non-Bank / QRIS', assetsReport.non_bank_balance],
          ['Piutang Kasbon Pelanggan', assetsReport.kasbon_receivable],
          ['TOTAL ASET WARUNG', assetsReport.total_assets],
        ]
      );
    } else if (reportSubTab === 'shifts') {
      exportToCsv(
        `laporan-shift-kasir-${todayStr}.csv`,
        ['Kasir', 'Buka', 'Tutup', 'Modal Awal', 'Sistem', 'Fisik', 'Selisih', 'Status'],
        shiftsReport.map((s) => [
          s.user_name,
          formatDateTime(s.opened_at),
          s.closed_at ? formatDateTime(s.closed_at) : '-',
          s.opening_cash,
          s.expected_cash,
          s.actual_cash ?? '-',
          s.difference ?? '-',
          s.status,
        ])
      );
    }
  };

  const activeTabMeta = TABS.find((t) => t.id === activeTab);
  const pendingCount = dashboard?.pending_online_count || 0;
  const todayRevenue = dashboard?.today?.revenue || 0;
  const todayProfit = dashboard?.today?.net_profit || 0;
  const marginPct = todayRevenue > 0 ? Math.round((todayProfit / todayRevenue) * 100) : 0;
  const maxChartVal = Math.max(1, ...(dashboard?.chart_7d || []).map((d) => d.revenue));

  return (
    <div className="flex min-h-screen bg-[#F4F2EE] text-[#1C1917]">
      {/* Sidebar Gelap Elegan (Desktop) */}
      <aside className="no-print hidden w-64 shrink-0 flex-col justify-between bg-[#152923] text-white lg:flex">
        <div>
          <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-amber-300">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">WarungKu</h1>
              <p className="text-[11px] text-white/65">Backoffice &amp; Keuangan</p>
            </div>
          </div>

          <div className="px-3 py-4">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-white/45">Menu Utama</p>
            <nav className="space-y-1">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#1F5E4B] font-semibold text-white'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${active ? 'text-amber-300' : 'text-white/60'}`} />
                      <span>{t.label}</span>
                    </span>
                    {t.id === 'orders' && pendingCount > 0 && (
                      <span className="tabular-nums rounded-full bg-[#B45309] px-2 py-0.5 text-[10px] font-bold text-white">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 p-4">
          <Link
            to="/pos"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-[#1C1917] transition-colors hover:bg-amber-400"
          >
            <MonitorSmartphone className="h-4 w-4" />
            <span>Buka Kasir (POS)</span>
          </Link>

          <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="truncate font-semibold text-white">{user?.name}</p>
              <p className="text-[11px] text-white/60">Administrator</p>
            </div>
            <button
              type="button"
              onClick={() => {
                clearAuthSession();
                navigate('/login', { replace: true });
              }}
              title="Keluar"
              className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 border-b border-[#E7E5E4] bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#1C1917]">{activeTabMeta?.label}</h2>
              <p className="hidden text-xs text-[#78716C] sm:block">{activeTabMeta?.desc}</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={refreshActiveTab}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Segarkan</span>
              </button>

              <Link
                to="/pos"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F5E4B] px-3 py-2 text-xs font-bold text-white lg:hidden"
              >
                <MonitorSmartphone className="h-3.5 w-3.5" />
                <span>POS</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  clearAuthSession();
                  navigate('/login', { replace: true });
                }}
                className="rounded-xl border border-[#E7E5E4] p-2 text-red-600 lg:hidden"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Navigation Pills */}
          <nav className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-0.5 lg:hidden">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                    active
                      ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                      : 'border-[#E7E5E4] bg-[#FAF8F5] text-[#1C1917]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                  {t.id === 'orders' && pendingCount > 0 && (
                    <span className="rounded-full bg-[#B45309] px-1.5 text-[10px] text-white">{pendingCount}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {toast && (
          <div className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-[#152923] px-4 py-3 text-sm font-semibold text-white shadow-lg">
            <Check className="h-4 w-4 text-amber-300" />
            <span>{toast}</span>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {/* ================= 1. DASHBOARD ================= */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* 4 KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#78716C]">Omset Hari Ini</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1F5E4B]/10 text-[#1F5E4B]">
                      <TrendingUp className="h-4.5 w-4.5" />
                    </div>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#1C1917]">{formatRupiah(todayRevenue)}</p>
                  <p className="mt-1 text-xs text-[#78716C]">{dashboard?.today?.tx_count || 0} transaksi selesai</p>
                </div>

                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#78716C]">Laba Bersih</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Wallet className="h-4.5 w-4.5" />
                    </div>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#1F5E4B]">{formatRupiah(todayProfit)}</p>
                  <p className="mt-1 text-xs text-[#78716C]">Margin bersih hari ini: {marginPct}%</p>
                </div>

                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#78716C]">Piutang Kasbon</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#B45309]">
                      <BookOpen className="h-4.5 w-4.5" />
                    </div>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#B45309]">
                    {formatRupiah(dashboard?.kasbon_open?.total_receivable || 0)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('finance')}
                    className="mt-1 text-xs font-semibold text-[#1F5E4B] hover:underline"
                  >
                    {dashboard?.kasbon_open?.count || 0} nota belum lunas &rarr;
                  </button>
                </div>

                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#78716C]">Order Online</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
                      <ShoppingBag className="h-4.5 w-4.5" />
                    </div>
                  </div>
                  <p className="tabular-nums mt-3 text-2xl font-bold text-[#1C1917]">{pendingCount}</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="mt-1 text-xs font-semibold text-[#1F5E4B] hover:underline"
                  >
                    {pendingCount > 0 ? 'Proses pesanan masuk →' : 'Semua pesanan beres →'}
                  </button>
                </div>
              </div>

              {/* Grafik 7 Hari & Transaksi Terbaru */}
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5 lg:col-span-7">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-[#1C1917]">Tren Penjualan 7 Hari Terakhir</h3>
                      <p className="text-xs text-[#78716C]">Total omset harian POS &amp; pesanan online selesai</p>
                    </div>
                  </div>

                  <div className="mt-4 flex h-52 items-end gap-2.5 border-b border-[#E7E5E4] pb-2">
                    {(dashboard?.chart_7d || []).map((item) => {
                      const heightPct = Math.max(4, Math.round((item.revenue / maxChartVal) * 100));
                      return (
                        <div key={item.day} className="group relative flex flex-1 flex-col items-center justify-end h-full">
                          <div className="pointer-events-none mb-1.5 hidden rounded-lg bg-[#152923] px-2 py-1 text-[10px] font-bold text-white group-hover:block tabular-nums whitespace-nowrap">
                            {formatRupiah(item.revenue)} ({item.tx_count}x)
                          </div>
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[44px] rounded-t-lg transition-colors ${
                              item.revenue > 0 ? 'bg-[#1F5E4B] group-hover:bg-[#B45309]' : 'bg-[#E7E5E4]'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex gap-2.5 text-center text-[11px] font-medium text-[#78716C]">
                    {(dashboard?.chart_7d || []).map((item) => (
                      <div key={item.day} className="flex-1 truncate">
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Transaksi Terbaru */}
                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5 lg:col-span-5">
                  <div className="mb-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-[#1C1917]">
                      <Receipt className="h-4 w-4 text-[#1F5E4B]" />
                      <span>Transaksi Terbaru</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="text-xs font-semibold text-[#1F5E4B] hover:underline"
                    >
                      Lihat Laporan
                    </button>
                  </div>
                  {!dashboard?.recent_transactions?.length ? (
                    <p className="py-12 text-center text-sm text-[#78716C]">Belum ada transaksi tercatat.</p>
                  ) : (
                    <div className="divide-y divide-[#E7E5E4]">
                      {dashboard.recent_transactions.map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between py-2.5 text-xs">
                          <div>
                            <p className="font-bold text-[#1C1917]">{tx.invoice_number}</p>
                            <p className="text-[11px] text-[#78716C]">
                              {tx.source.toUpperCase()} &bull; {tx.payment_method} &bull; {formatDateTime(tx.created_at)}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="font-bold text-[#1F5E4B]">{formatRupiah(tx.total)}</p>
                            <span className="text-[10px] uppercase text-[#78716C]">{tx.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Peringatan Stok & Kedaluwarsa */}
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <div className="mb-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-[#1C1917]">
                      <AlertTriangle className="h-4 w-4 text-[#B45309]" />
                      <span>Stok Menipis (Stok &le; Min. Stok)</span>
                    </div>
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700">
                      {dashboard?.low_stock?.length || 0} item
                    </span>
                  </div>
                  {!dashboard?.low_stock?.length ? (
                    <p className="py-4 text-sm text-[#78716C]">Semua stok produk dalam kondisi aman.</p>
                  ) : (
                    <div className="divide-y divide-[#E7E5E4]">
                      {dashboard.low_stock.map((p) => (
                        <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                          <span className="font-medium">{p.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums rounded-lg bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700">
                              Sisa {formatQty(p.stock)} {p.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab('inventory')}
                              className="text-xs font-semibold text-[#1F5E4B] hover:underline"
                            >
                              Kulakan
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <div className="mb-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-[#1C1917]">
                      <CalendarClock className="h-4 w-4 text-red-600" />
                      <span>Mendekati Kedaluwarsa (&le; 30 Hari)</span>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      {dashboard?.near_expiry?.length || 0} item
                    </span>
                  </div>
                  {!dashboard?.near_expiry?.length ? (
                    <p className="py-4 text-sm text-[#78716C]">Tidak ada produk mendekati tanggal kedaluwarsa.</p>
                  ) : (
                    <div className="divide-y divide-[#E7E5E4]">
                      {dashboard.near_expiry.map((p) => (
                        <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                          <span className="font-medium">
                            {p.name} ({formatQty(p.stock)} {p.unit})
                          </span>
                          <span className="rounded-lg bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            Exp: {formatDateOnly(p.expiry_date)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= 2. PESANAN ONLINE ================= */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'pending', 'processing', 'completed', 'cancelled'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`rounded-full border px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
                        orderStatusFilter === st
                          ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                          : 'border-[#E7E5E4] bg-white'
                      }`}
                    >
                      {st === 'all' ? 'Semua Pesanan' : st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {orders.length === 0 ? (
                  <div className="rounded-2xl border border-[#E7E5E4] bg-white py-14 text-center text-sm text-[#78716C]">
                    Belum ada pesanan online pada filter ini.
                  </div>
                ) : (
                  orders.map((ord) => (
                    <div key={ord.id} className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E5E4] pb-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#1C1917]">{ord.invoice_number}</span>
                            <span className="rounded-full border border-[#E7E5E4] bg-[#FAF8F5] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#78716C]">
                              {ord.fulfillment_type === 'delivery' ? 'Antar' : 'Ambil di Warung'}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                ord.status === 'completed'
                                  ? 'bg-[#1F5E4B]/10 text-[#1F5E4B]'
                                  : ord.status === 'cancelled'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {ord.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#78716C]">
                            {ord.customer_name} ({ord.customer_phone}) &bull; {formatDateTime(ord.created_at)}
                          </p>
                          {ord.customer_address && (
                            <p className="mt-1 text-xs text-[#1C1917]">Alamat: {ord.customer_address}</p>
                          )}
                        </div>

                        <div className="text-right tabular-nums">
                          <p className="text-lg font-bold text-[#1F5E4B]">{formatRupiah(ord.total)}</p>
                          <p className="text-xs text-[#78716C]">
                            {ord.payment_method === 'cash' ? 'Tunai / COD' : ord.payment_account_name || 'Non-Tunai'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1 text-xs">
                        {(ord.items || []).map((it) => (
                          <div key={it.id} className="flex justify-between tabular-nums">
                            <span>
                              {it.product_name} ({formatQty(it.qty)}x)
                            </span>
                            <span className="font-medium">{formatRupiah(it.subtotal)}</span>
                          </div>
                        ))}
                      </div>

                      {(ord.status === 'pending' || ord.status === 'processing') && (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E7E5E4] pt-3.5">
                          {ord.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateOrderStatus(ord.id, 'processing')}
                              className="rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] px-3.5 py-2 text-xs font-bold text-[#1C1917]"
                            >
                              Tandai Diproses
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(ord.id, 'completed')}
                            className="rounded-xl bg-[#1F5E4B] px-4 py-2 text-xs font-bold text-white"
                          >
                            Selesaikan (Potong Stok &amp; Catat Kas)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(ord.id, 'cancelled')}
                            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700"
                          >
                            Batalkan
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ================= 3. INVENTORI & PRODUK ================= */}
          {activeTab === 'inventory' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E5E4] bg-white p-4">
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
                    <input
                      type="text"
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                      placeholder="Cari nama atau barcode..."
                      className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] py-2 pl-9 pr-3 text-xs focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <select
                    value={invCategory}
                    onChange={(e) => setInvCategory(e.target.value)}
                    className="rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">Semua Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <form onSubmit={handleAddCategory} className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Kategori baru..."
                      className="rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-xs focus:border-[#1F5E4B] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs font-bold hover:bg-[#FAF8F5]"
                    >
                      + Kategori
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => openProductModal()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F5E4B] px-4 py-2 text-xs font-bold text-white hover:bg-[#184A3B]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Produk</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E7E5E4] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-xs font-bold uppercase text-[#78716C]">
                    <tr>
                      <th className="px-4 py-3.5">Produk</th>
                      <th className="px-4 py-3.5">Kategori</th>
                      <th className="px-4 py-3.5 text-right">HPP / Modal</th>
                      <th className="px-4 py-3.5 text-right">Harga Jual</th>
                      <th className="px-4 py-3.5 text-right">Margin</th>
                      <th className="px-4 py-3.5 text-right">Stok</th>
                      <th className="px-4 py-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4]">
                    {filteredInventory.map((p) => {
                      const margin = Number(p.sell_price) - Number(p.cost_price);
                      return (
                        <tr
                          key={p.id}
                          className={`transition-colors hover:bg-[#FAF8F5]/60 ${!p.is_active ? 'bg-gray-50 opacity-60' : ''}`}
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              {p.image_url ? (
                                <img
                                  src={p.image_url}
                                  alt={p.name}
                                  className="h-10 w-10 rounded-xl border border-[#E7E5E4] object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] text-[#78716C]">
                                  <Package className="h-4 w-4" />
                                </div>
                              )}
                              <div>
                                <p className="font-semibold text-[#1C1917]">{p.name}</p>
                                <p className="text-xs text-[#78716C]">
                                  {p.sku_barcode || 'Tanpa Barcode'} &bull; {p.unit}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#78716C]">{p.category_name || '-'}</td>
                          <td className="px-4 py-3.5 text-right tabular-nums">{formatRupiah(p.cost_price)}</td>
                          <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#1F5E4B]">
                            {formatRupiah(p.sell_price)}
                          </td>
                          <td className="px-4 py-3.5 text-right text-xs font-semibold tabular-nums text-[#78716C]">
                            +{formatRupiah(margin)}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums">
                            <span
                              className={`rounded-lg px-2 py-0.5 text-xs font-bold ${
                                Number(p.stock) <= Number(p.min_stock)
                                  ? 'bg-red-50 text-red-600'
                                  : 'bg-[#FAF8F5] text-[#1C1917]'
                              }`}
                            >
                              {formatQty(p.stock)} {p.unit}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustModalProduct(p);
                                  setAdjustForm({
                                    type: 'in',
                                    qty_change: '',
                                    new_stock: String(p.stock),
                                    notes: '',
                                    payment_account_id: accounts[0]?.id ? String(accounts[0].id) : '',
                                    restock_cost: '',
                                  });
                                }}
                                className="rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-xs font-semibold hover:bg-[#FAF8F5]"
                              >
                                Opname / Stok
                              </button>
                              <button
                                type="button"
                                onClick={() => openProductModal(p)}
                                className="rounded-xl border border-[#E7E5E4] p-2 text-[#1C1917] hover:bg-[#FAF8F5]"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 4. KEUANGAN & KASBON ================= */}
          {activeTab === 'finance' && (
            <div className="space-y-6">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold">Master Akun Pembayaran &amp; Saldo Real-Time</h3>
                    <p className="text-xs text-[#78716C]">
                      Total seluruh saldo kas/bank/e-wallet:{' '}
                      <strong className="tabular-nums text-[#1F5E4B]">{formatRupiah(totalAllAccountsBalance)}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAccountModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F5E4B] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Akun</span>
                  </button>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  {accounts.map((acc) => (
                    <div key={acc.id} className="rounded-2xl border border-[#E7E5E4] bg-white p-4">
                      <span className="inline-block rounded-md bg-[#FAF8F5] px-2 py-0.5 text-[11px] font-bold uppercase text-[#78716C]">
                        {acc.type}
                      </span>
                      <p className="mt-2 font-bold text-[#1C1917]">{acc.name}</p>
                      {acc.account_number && <p className="text-xs text-[#78716C]">{acc.account_number}</p>}
                      <p className="tabular-nums mt-2.5 text-xl font-bold text-[#1F5E4B]">{formatRupiah(acc.balance)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <h3 className="mb-3.5 font-bold text-[#1C1917]">Catat Kas Masuk / Keluar Manual</h3>
                  <form onSubmit={handleAddCashFlow} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCashFlowForm({ ...cashFlowForm, type: 'out', category: 'operational' })}
                        className={`rounded-xl border py-2 text-xs font-bold ${
                          cashFlowForm.type === 'out'
                            ? 'border-red-600 bg-red-50 text-red-700'
                            : 'border-[#E7E5E4]'
                        }`}
                      >
                        Kas Keluar (Biaya/Kulakan)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCashFlowForm({ ...cashFlowForm, type: 'in', category: 'shift_adjustment' })}
                        className={`rounded-xl border py-2 text-xs font-bold ${
                          cashFlowForm.type === 'in'
                            ? 'border-[#1F5E4B] bg-[#1F5E4B]/10 text-[#1F5E4B]'
                            : 'border-[#E7E5E4]'
                        }`}
                      >
                        Kas Masuk (Setor Modal)
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={cashFlowForm.payment_account_id}
                        onChange={(e) => setCashFlowForm({ ...cashFlowForm, payment_account_id: e.target.value })}
                        className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs"
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={cashFlowForm.category}
                        onChange={(e) => setCashFlowForm({ ...cashFlowForm, category: e.target.value })}
                        className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs"
                      >
                        <option value="operational">Biaya Operasional</option>
                        <option value="restock">Belanja Kulakan</option>
                        <option value="shift_adjustment">Setor / Tarik Modal</option>
                      </select>
                    </div>
                    <input
                      type="number"
                      min="1"
                      required
                      value={cashFlowForm.amount}
                      onChange={(e) => setCashFlowForm({ ...cashFlowForm, amount: e.target.value })}
                      placeholder="Nominal (Rp)"
                      className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-semibold"
                    />
                    <input
                      type="text"
                      required
                      value={cashFlowForm.description}
                      onChange={(e) => setCashFlowForm({ ...cashFlowForm, description: e.target.value })}
                      placeholder="Keterangan (misal: Bayar listrik token / Kulakan beras)"
                      className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-[#1F5E4B] py-2.5 text-xs font-bold text-white"
                    >
                      Simpan Catatan Kas
                    </button>
                  </form>

                  <div className="mt-5 border-t border-[#E7E5E4] pt-4">
                    <h4 className="mb-2.5 text-xs font-bold uppercase text-[#78716C]">Riwayat Arus Kas Terbaru</h4>
                    <div className="max-h-64 space-y-2.5 overflow-y-auto">
                      {cashFlows.map((cf) => (
                        <div key={cf.id} className="flex items-center justify-between border-b border-[#E7E5E4] pb-2 text-xs">
                          <div className="flex items-center gap-2.5">
                            {cf.type === 'in' ? (
                              <ArrowDownLeft className="h-4 w-4 text-[#1F5E4B]" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4 text-red-600" />
                            )}
                            <div>
                              <p className="font-semibold text-[#1C1917]">{cf.description}</p>
                              <p className="text-[11px] text-[#78716C]">
                                {cf.account_name} &bull; {formatDateTime(cf.created_at)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`tabular-nums font-bold ${
                              cf.type === 'in' ? 'text-[#1F5E4B]' : 'text-red-600'
                            }`}
                          >
                            {cf.type === 'in' ? '+' : '-'}
                            {formatRupiah(cf.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                  <div className="mb-3.5 flex items-center justify-between">
                    <h3 className="font-bold text-[#1C1917]">Daftar Kasbon / Piutang Pelanggan</h3>
                    <select
                      value={kasbonFilter}
                      onChange={(e) => setKasbonFilter(e.target.value)}
                      className="rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="open">Belum Lunas</option>
                      <option value="paid">Sudah Lunas</option>
                      <option value="all">Semua</option>
                    </select>
                  </div>

                  <div className="max-h-[450px] space-y-2.5 overflow-y-auto">
                    {kasbons.length === 0 ? (
                      <p className="py-12 text-center text-sm text-[#78716C]">Tidak ada data kasbon.</p>
                    ) : (
                      kasbons.map((k) => (
                        <div key={k.id} className="rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5 text-sm">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-bold text-[#1C1917]">{k.customer_name || 'Tanpa Nama'}</p>
                              <p className="text-xs text-[#78716C]">
                                {k.customer_phone} &bull; {k.invoice_number}
                              </p>
                              <p className="text-[11px] text-[#78716C]">{formatDateTime(k.created_at)}</p>
                            </div>
                            <div className="text-right tabular-nums">
                              <p className="text-xs text-[#78716C]">Total: {formatRupiah(k.total)}</p>
                              <p className="font-bold text-[#B45309]">Sisa: {formatRupiah(k.remaining)}</p>
                            </div>
                          </div>
                          {k.kasbon_status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayKasbonTarget(k);
                                setPayKasbonForm({
                                  payment_account_id: accounts[0]?.id ? String(accounts[0].id) : '',
                                  amount: String(k.remaining),
                                  notes: '',
                                });
                              }}
                              className="mt-3 w-full rounded-xl bg-[#1F5E4B] py-2 text-xs font-bold text-white"
                            >
                              Bayar / Cicil Kasbon
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= 5. LAPORAN KOMPLIT ================= */}
          {activeTab === 'reports' && (
            <div className="space-y-5">
              <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E5E4] bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={reportStart}
                    onChange={(e) => setReportStart(e.target.value)}
                    className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold"
                  />
                  <span className="text-xs text-[#78716C]">s/d</span>
                  <input
                    type="date"
                    value={reportEnd}
                    onChange={(e) => setReportEnd(e.target.value)}
                    className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={loadReports}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F5E4B] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Terapkan</span>
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleExportReportCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-3.5 py-2 text-xs font-bold hover:bg-[#FAF8F5]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-3.5 py-2 text-xs font-bold hover:bg-[#FAF8F5]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              <div className="no-print flex flex-wrap gap-1.5">
                {[
                  { id: 'profit', label: 'Omset & Laba Rugi' },
                  { id: 'stock', label: 'Laporan Stok' },
                  { id: 'assets', label: 'Aset Warung' },
                  { id: 'shifts', label: 'Shift / Tutup Kasir' },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setReportSubTab(st.id)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-bold ${
                      reportSubTab === st.id
                        ? 'border-[#1F5E4B] bg-[#1F5E4B] text-white'
                        : 'border-[#E7E5E4] bg-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="print-report-area space-y-5">
                {reportSubTab === 'profit' && profitReport && (
                  <div className="space-y-4">
                    <div className="grid gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
                      <div className="rounded-2xl border border-[#E7E5E4] bg-white p-4">
                        <p className="text-xs text-[#78716C]">Omset Kotor</p>
                        <p className="tabular-nums mt-1 text-lg font-bold">{formatRupiah(profitReport.summary.gross_revenue)}</p>
                      </div>
                      <div className="rounded-2xl border border-[#E7E5E4] bg-white p-4">
                        <p className="text-xs text-[#78716C]">Total HPP (Modal)</p>
                        <p className="tabular-nums mt-1 text-lg font-bold">{formatRupiah(profitReport.summary.total_hpp)}</p>
                      </div>
                      <div className="rounded-2xl border border-[#E7E5E4] bg-white p-4">
                        <p className="text-xs text-[#78716C]">Laba Kotor</p>
                        <p className="tabular-nums mt-1 text-lg font-bold text-[#1F5E4B]">
                          {formatRupiah(profitReport.summary.gross_profit)}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[#E7E5E4] bg-white p-4">
                        <p className="text-xs text-[#78716C]">Biaya Operasional</p>
                        <p className="tabular-nums mt-1 text-lg font-bold text-red-600">
                          {formatRupiah(profitReport.summary.operational_cost)}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[#1F5E4B] bg-[#1F5E4B]/5 p-4">
                        <p className="text-xs font-bold text-[#1F5E4B]">Laba Bersih</p>
                        <p className="tabular-nums mt-1 text-lg font-bold text-[#1F5E4B]">
                          {formatRupiah(profitReport.summary.net_profit)}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                      <h3 className="mb-3 font-bold">Breakdown per Metode &amp; Akun Pembayaran</h3>
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[#E7E5E4] text-xs uppercase text-[#78716C]">
                          <tr>
                            <th className="py-2.5">Akun / Metode</th>
                            <th className="py-2.5 text-right">Jumlah Transaksi</th>
                            <th className="py-2.5 text-right">Total Nominal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7E5E4]">
                          {profitReport.breakdown.map((b, i) => (
                            <tr key={i}>
                              <td className="py-3 font-medium">
                                {b.account_name} <span className="text-xs text-[#78716C]">({b.payment_method})</span>
                              </td>
                              <td className="py-3 text-right tabular-nums">{b.tx_count}</td>
                              <td className="py-3 text-right font-bold tabular-nums">{formatRupiah(b.total_amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {reportSubTab === 'stock' && stockReport && (
                  <div className="space-y-5">
                    <div className="grid gap-5 lg:grid-cols-2">
                      <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                        <h3 className="mb-3 font-bold text-[#1F5E4B]">Produk Terlaris (Fast Moving)</h3>
                        <div className="divide-y divide-[#E7E5E4] text-sm">
                          {stockReport.fast_moving.map((p) => (
                            <div key={p.id} className="flex justify-between py-2.5">
                              <span>{p.name}</span>
                              <span className="tabular-nums font-bold">
                                Terjual {formatQty(p.qty_sold)} {p.unit}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                        <h3 className="mb-3 font-bold text-[#B45309]">Produk Kurang Laku (Slow Moving)</h3>
                        <div className="divide-y divide-[#E7E5E4] text-sm">
                          {stockReport.slow_moving.map((p) => (
                            <div key={p.id} className="flex justify-between py-2.5">
                              <span>{p.name}</span>
                              <span className="tabular-nums text-[#78716C]">
                                Terjual {formatQty(p.qty_sold)} (Stok: {formatQty(p.stock)})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                      <h3 className="mb-3 font-bold">Riwayat Stok Masuk &amp; Keluar</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#E7E5E4] uppercase text-[#78716C]">
                            <tr>
                              <th className="py-2.5">Waktu</th>
                              <th className="py-2.5">Produk</th>
                              <th className="py-2.5">Tipe</th>
                              <th className="py-2.5 text-right">Perubahan</th>
                              <th className="py-2.5 text-right">Stok Akhir</th>
                              <th className="py-2.5">Catatan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E7E5E4]">
                            {stockReport.movements.map((m) => (
                              <tr key={m.id}>
                                <td className="py-2.5">{formatDateTime(m.created_at)}</td>
                                <td className="py-2.5 font-semibold">{m.product_name}</td>
                                <td className="py-2.5 uppercase">{m.type}</td>
                                <td
                                  className={`py-2.5 text-right font-bold tabular-nums ${
                                    Number(m.qty_change) >= 0 ? 'text-[#1F5E4B]' : 'text-red-600'
                                  }`}
                                >
                                  {Number(m.qty_change) >= 0 ? '+' : ''}
                                  {formatQty(m.qty_change)}
                                </td>
                                <td className="py-2.5 text-right tabular-nums">{formatQty(m.stock_after)}</td>
                                <td className="py-2.5 text-[#78716C]">{m.notes}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {reportSubTab === 'assets' && assetsReport && (
                  <div className="rounded-2xl border border-[#E7E5E4] bg-white p-6">
                    <h3 className="mb-4 text-lg font-bold">Laporan Kalkulasi Aset Warung</h3>
                    <div className="space-y-3 text-sm tabular-nums">
                      <div className="flex justify-between border-b border-[#E7E5E4] pb-2.5">
                        <span>Total Nilai Modal Stok di Rak (HPP)</span>
                        <span className="font-bold">{formatRupiah(assetsReport.inventory_cost_value)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E7E5E4] pb-2.5">
                        <span>Total Saldo Kas Tunai</span>
                        <span className="font-bold">{formatRupiah(assetsReport.cash_balance)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E7E5E4] pb-2.5">
                        <span>Total Saldo Rekening Bank</span>
                        <span className="font-bold">{formatRupiah(assetsReport.bank_balance)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E7E5E4] pb-2.5">
                        <span>Total Saldo Non-Bank (QRIS / E-Wallet)</span>
                        <span className="font-bold">{formatRupiah(assetsReport.non_bank_balance)}</span>
                      </div>
                      <div className="flex justify-between border-b border-[#E7E5E4] pb-2.5">
                        <span>Total Piutang Kasbon Pelanggan</span>
                        <span className="font-bold">{formatRupiah(assetsReport.kasbon_receivable)}</span>
                      </div>
                      <div className="flex justify-between pt-2 text-lg font-bold text-[#1F5E4B]">
                        <span>TOTAL KEKAYAAN / ASET WARUNG</span>
                        <span>{formatRupiah(assetsReport.total_assets)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {reportSubTab === 'shifts' && (
                  <div className="rounded-2xl border border-[#E7E5E4] bg-white p-5">
                    <h3 className="mb-3 font-bold">Riwayat Shift / Tutup Kasir</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E7E5E4] uppercase text-[#78716C]">
                          <tr>
                            <th className="py-2.5">Kasir</th>
                            <th className="py-2.5">Buka</th>
                            <th className="py-2.5">Tutup</th>
                            <th className="py-2.5 text-right">Modal Awal</th>
                            <th className="py-2.5 text-right">Uang Sistem</th>
                            <th className="py-2.5 text-right">Uang Fisik</th>
                            <th className="py-2.5 text-right">Selisih</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7E5E4]">
                          {shiftsReport.map((s) => (
                            <tr key={s.id}>
                              <td className="py-2.5 font-semibold">{s.user_name}</td>
                              <td className="py-2.5">{formatDateTime(s.opened_at)}</td>
                              <td className="py-2.5">{s.closed_at ? formatDateTime(s.closed_at) : 'Aktif'}</td>
                              <td className="py-2.5 text-right tabular-nums">{formatRupiah(s.opening_cash)}</td>
                              <td className="py-2.5 text-right tabular-nums">{formatRupiah(s.expected_cash)}</td>
                              <td className="py-2.5 text-right tabular-nums">
                                {s.actual_cash !== null ? formatRupiah(s.actual_cash) : '-'}
                              </td>
                              <td
                                className={`py-2.5 text-right font-bold tabular-nums ${
                                  Number(s.difference) < 0 ? 'text-red-600' : 'text-[#1F5E4B]'
                                }`}
                              >
                                {s.difference !== null ? formatRupiah(s.difference) : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 6. PENGATURAN TOKO & AKUN ================= */}
          {activeTab === 'settings' && storeSettings && (
            <div className="grid gap-6 lg:grid-cols-2">
              <form onSubmit={handleSaveSettings} className="space-y-4 rounded-2xl border border-[#E7E5E4] bg-white p-6">
                <h3 className="text-base font-bold">Pengaturan Toko &amp; Frontstore</h3>

                <div className="flex items-center justify-between rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#1C1917]">Aktifkan Frontstore (Belanja Online)</p>
                    <p className="text-xs text-[#78716C]">
                      Jika Nonaktif, halaman utama (/) langsung menampilkan Login Panel.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={storeSettings.frontstore_enabled}
                    onChange={(e) => setStoreSettings({ ...storeSettings, frontstore_enabled: e.target.checked })}
                    className="h-5 w-5 accent-[#1F5E4B]"
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#1C1917]">Status Warung Buka</p>
                    <p className="text-xs text-[#78716C]">Tentukan apakah pelanggan online bisa checkout saat ini.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={storeSettings.is_open}
                    onChange={(e) => setStoreSettings({ ...storeSettings, is_open: e.target.checked })}
                    className="h-5 w-5 accent-[#1F5E4B]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Nama Warung</label>
                  <input
                    type="text"
                    required
                    value={storeSettings.store_name}
                    onChange={(e) => setStoreSettings({ ...storeSettings, store_name: e.target.value })}
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Alamat Warung</label>
                  <textarea
                    rows={2}
                    value={storeSettings.store_address || ''}
                    onChange={(e) => setStoreSettings({ ...storeSettings, store_address: e.target.value })}
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">No. WhatsApp Warung</label>
                    <input
                      type="text"
                      value={storeSettings.whatsapp_number || ''}
                      onChange={(e) => setStoreSettings({ ...storeSettings, whatsapp_number: e.target.value })}
                      placeholder="6281234567890"
                      className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">Ongkir Antar Lokal (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      value={storeSettings.delivery_fee}
                      onChange={(e) => setStoreSettings({ ...storeSettings, delivery_fee: e.target.value })}
                      className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Jam Operasional</label>
                  <input
                    type="text"
                    value={storeSettings.open_hours || ''}
                    onChange={(e) => setStoreSettings({ ...storeSettings, open_hours: e.target.value })}
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <button type="submit" className="w-full rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                  Simpan Pengaturan
                </button>
              </form>

              <div className="space-y-4 rounded-2xl border border-[#E7E5E4] bg-white p-6">
                <h3 className="text-base font-bold">Akun Pengguna (Admin &amp; Kasir)</h3>
                <form onSubmit={handleAddUser} className="space-y-2.5 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-4">
                  <p className="text-xs font-bold uppercase text-[#78716C]">Tambah Akun Baru</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={newUserForm.name}
                      onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                      placeholder="Nama Lengkap"
                      className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={newUserForm.username}
                      onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                      placeholder="Username"
                      className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="password"
                      required
                      value={newUserForm.password}
                      onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                      placeholder="Password"
                      className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs"
                    />
                    <select
                      value={newUserForm.role}
                      onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                      className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs font-semibold"
                    >
                      <option value="kasir">Kasir</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <button type="submit" className="w-full rounded-xl bg-[#1F5E4B] py-2.5 text-xs font-bold text-white">
                    Tambah Pengguna
                  </button>
                </form>

                <div className="divide-y divide-[#E7E5E4]">
                  {usersList.map((u) => (
                    <div key={u.id} className="flex items-center justify-between py-3 text-sm">
                      <div>
                        <p className="font-semibold">{u.name}</p>
                        <p className="text-xs text-[#78716C]">
                          @{u.username} &bull; <span className="font-semibold uppercase">{u.role}</span>
                        </p>
                      </div>
                      {u.id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.id)}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modal Tambah / Edit Produk */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E7E5E4] pb-3">
              <h3 className="text-base font-bold">{editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}</h3>
              <button type="button" onClick={() => setProductModalOpen(false)} className="p-1 text-[#78716C]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Nama Produk *</label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Kategori</label>
                  <select
                    value={productForm.category_id}
                    onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })}
                    className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                  >
                    <option value="">Tanpa Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">SKU / Barcode</label>
                  <input
                    type="text"
                    value={productForm.sku_barcode}
                    onChange={(e) => setProductForm({ ...productForm, sku_barcode: e.target.value })}
                    className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Satuan</label>
                  <input
                    type="text"
                    value={productForm.unit}
                    onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                    placeholder="pcs/kg/botol"
                    className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Harga Modal (HPP)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.cost_price}
                    onChange={(e) => setProductForm({ ...productForm, cost_price: e.target.value })}
                    className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Harga Jual</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.sell_price}
                    onChange={(e) => setProductForm({ ...productForm, sell_price: e.target.value })}
                    className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {!editingProduct && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Stok Awal</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={productForm.stock}
                      onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                      className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-semibold">Min. Stok</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={productForm.min_stock}
                    onChange={(e) => setProductForm({ ...productForm, min_stock: e.target.value })}
                    className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tgl Kedaluwarsa</label>
                  <input
                    type="date"
                    value={productForm.expiry_date}
                    onChange={(e) => setProductForm({ ...productForm, expiry_date: e.target.value })}
                    className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Foto Produk (Opsional, maks 3MB)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProductForm({ ...productForm, imageFile: e.target.files?.[0] || null })}
                  className="w-full text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={productForm.is_active}
                  onChange={(e) => setProductForm({ ...productForm, is_active: e.target.checked })}
                  className="h-4 w-4 accent-[#1F5E4B]"
                />
                <span>Produk Aktif (Tampil di Kasir &amp; Frontstore)</span>
              </label>

              <button type="submit" className="w-full rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Simpan Produk
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Stock Opname / Penyesuaian Stok */}
      {adjustModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E7E5E4] pb-2">
              <h3 className="text-base font-bold">Penyesuaian Stok: {adjustModalProduct.name}</h3>
              <button type="button" onClick={() => setAdjustModalProduct(null)} className="p-1 text-[#78716C]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-[#78716C]">
              Stok saat ini: <strong>{formatQty(adjustModalProduct.stock)} {adjustModalProduct.unit}</strong>
            </p>
            <form onSubmit={handleAdjustStock} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Jenis Penyesuaian</label>
                <select
                  value={adjustForm.type}
                  onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value })}
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2.5 text-sm"
                >
                  <option value="in">Kulakan / Stok Masuk (+)</option>
                  <option value="opname_adjustment">Stock Opname (Set Stok Fisik Baru)</option>
                  <option value="damaged">Barang Rusak / Hilang (-)</option>
                  <option value="expired">Barang Kedaluwarsa (-)</option>
                </select>
              </div>
              {adjustForm.type === 'opname_adjustment' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Jumlah Stok Fisik Sebenarnya</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={adjustForm.new_stock}
                    onChange={(e) => setAdjustForm({ ...adjustForm, new_stock: e.target.value })}
                    className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold">Jumlah ({adjustModalProduct.unit})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={adjustForm.qty_change}
                    onChange={(e) => setAdjustForm({ ...adjustForm, qty_change: e.target.value })}
                    className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>
              )}

              {adjustForm.type === 'in' && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF8F5] p-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Biaya Kulakan (Opsional)</label>
                    <input
                      type="number"
                      min="0"
                      value={adjustForm.restock_cost}
                      onChange={(e) => setAdjustForm({ ...adjustForm, restock_cost: e.target.value })}
                      placeholder="Rp 0"
                      className="tabular-nums w-full rounded-lg border border-[#E7E5E4] bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Potong Saldo Akun</label>
                    <select
                      value={adjustForm.payment_account_id}
                      onChange={(e) => setAdjustForm({ ...adjustForm, payment_account_id: e.target.value })}
                      className="w-full rounded-lg border border-[#E7E5E4] bg-white px-2.5 py-1.5 text-xs"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold">Catatan</label>
                <input
                  type="text"
                  value={adjustForm.notes}
                  onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
                  placeholder="Keterangan penyesuaian..."
                  className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Simpan Penyesuaian Stok
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Akun Pembayaran */}
      {accountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E7E5E4] pb-2">
              <h3 className="text-base font-bold">Tambah Akun Pembayaran</h3>
              <button type="button" onClick={() => setAccountModalOpen(false)} className="p-1 text-[#78716C]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddAccount} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Nama Akun *</label>
                <input
                  type="text"
                  required
                  value={accountForm.name}
                  onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                  placeholder="Misal: Bank Mandiri / OVO"
                  className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Jenis Akun</label>
                <select
                  value={accountForm.type}
                  onChange={(e) => setAccountForm({ ...accountForm, type: e.target.value })}
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2.5 text-sm"
                >
                  <option value="cash">Tunai (Cash)</option>
                  <option value="bank">Transfer Bank</option>
                  <option value="non_bank">Non-Bank (QRIS / E-Wallet)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Nomor Rekening / ID (Opsional)</label>
                <input
                  type="text"
                  value={accountForm.account_number}
                  onChange={(e) => setAccountForm({ ...accountForm, account_number: e.target.value })}
                  className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Saldo Awal (Rp)</label>
                <input
                  type="number"
                  min="0"
                  value={accountForm.balance}
                  onChange={(e) => setAccountForm({ ...accountForm, balance: e.target.value })}
                  className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Simpan Akun
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Bayar / Cicil Kasbon */}
      {payKasbonTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E7E5E4] pb-2">
              <h3 className="text-base font-bold">Bayar Kasbon: {payKasbonTarget.customer_name}</h3>
              <button type="button" onClick={() => setPayKasbonTarget(null)} className="p-1 text-[#78716C]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-[#78716C]">
              Sisa hutang: <strong className="text-[#B45309]">{formatRupiah(payKasbonTarget.remaining)}</strong>
            </p>
            <form onSubmit={handlePayKasbon} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Masuk ke Akun Pembayaran</label>
                <select
                  value={payKasbonForm.payment_account_id}
                  onChange={(e) => setPayKasbonForm({ ...payKasbonForm, payment_account_id: e.target.value })}
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2.5 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Nominal Bayar / Cicil (Rp)</label>
                <input
                  type="number"
                  min="1"
                  max={payKasbonTarget.remaining}
                  required
                  value={payKasbonForm.amount}
                  onChange={(e) => setPayKasbonForm({ ...payKasbonForm, amount: e.target.value })}
                  className="tabular-nums w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={payKasbonForm.notes}
                  onChange={(e) => setPayKasbonForm({ ...payKasbonForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-[#1F5E4B] py-3 text-sm font-bold text-white">
                Catat Pembayaran Kasbon
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
